import { Cloud, Leaf, Sparkle } from "lucide-react";
export function World({
  days,
  hour,
  done,
  total,
  water,
}: {
  days: number;
  hour: number;
  done: number;
  total: number;
  water: number;
}) {
  const night = hour < 5 || hour >= 19;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <section
      className={
        "world " +
        (night ? "night" : hour < 10 ? "dawn" : hour >= 16 ? "gold" : "")
      }
    >
      <div className="land" />
      <div className="sun" />
      <Cloud className="cloud" fill="white" stroke="none" size={94} />
      <svg className="birds" viewBox="0 0 100 36">
        <path
          d="M2 12q9-2 13 6q1-7 11-10M40 25q7-2 10 4q1-6 9-7M65 7q6-3 10 4q0-5 9-9"
          fill="none"
          stroke="#354c45"
          strokeWidth="2"
        />
      </svg>
      {Array.from({ length: night ? 26 : 5 + Math.min(done, 20) }, (_, i) => (
        <Sparkle
          key={i}
          size={5 + (i % 8)}
          fill="currentColor"
          className="spark"
          style={{
            width: 5 + (i % 8),
            height: 5 + (i % 8),
            left: ((i * 37) % 99) + "%",
            top: (night ? (i * 17) % 90 : 62 + ((i * 7) % 30)) + "%",
            animationDelay: -i * 0.7 + "s",
          }}
        />
      ))}
      <Leaf className="fall" size={16} fill="#bfcc58" />
      <div className="ripples" />
      {days >= 3 && (
        <span className="garland" title="Three active days">
          ✿ ❀ ✿
        </span>
      )}
      <svg viewBox="0 0 24 24" className="butterfly" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 12Q-3-6 3 12Q1 22 12 15Q23 22 21 12Q27-6 12 12"
        />
      </svg>
      <div
        className="flowers"
        style={{ fontSize: 18 + Math.min(15, water / 150) }}
      >
        ⚘ {"✿ ".repeat(Math.min(done, 9))}
      </div>
      <div className="progressBox">
        <div
          className="ring"
          style={{ background: `conic-gradient(#467756 ${pct}%,#dce6d8 0)` }}
        >
          <b>{pct}%</b>
        </div>
        <div>
          <strong>Daily progress</strong>
          <small>
            {done} of {total} completed
          </small>
        </div>
      </div>
    </section>
  );
}
