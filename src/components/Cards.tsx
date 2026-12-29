import type { ReactNode } from "react";
import { Check } from "lucide-react";
export function Card({
  title,
  action,
  children,
  style = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  style?: string;
}) {
  return (
    <section className={"card " + style}>
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
export function Tick({
  done,
  onClick,
  title,
}: {
  done: boolean;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      aria-label={(done ? "Undo " : "Complete ") + title}
      onClick={onClick}
      className={"tick " + (done ? "checked" : "")}
    >
      {done && <Check size={16} />}
    </button>
  );
}
