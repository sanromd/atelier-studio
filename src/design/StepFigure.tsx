// One assembly figure (src/design/figure.ts) as SVG. Darker pieces lie right side up, lighter ones wrong side up.
import type { Figure } from "./figure";
import { pathD } from "../pattern/geometry";

const TONE = { right: "#9fb3c8", wrong: "#e6ecf3" };

export function StepFigure({ fig, label }: { fig: Figure; label: string }) {
  const [x0, y0, x1, y1] = fig.bounds;
  const m = 2;
  const id = `arrow-${Math.round(x0 * 100)}-${Math.round(y1 * 100)}`;
  return (
    <svg
      className="stepfig"
      viewBox={`${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={label}
    >
      <defs>
        <marker id={id} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0L10,5L0,10Z" fill="#1f5fbf" />
        </marker>
      </defs>
      {fig.pieces.map((p) => (
        <g key={p.code}>
          <path
            d={pathD(p.outline, true)}
            fill={TONE[p.tone]}
            stroke="#333"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
          {p.joined.map((e, i) => (
            <path
              key={i}
              d={pathD(e, false)}
              fill="none"
              stroke="#c0392b"
              strokeWidth={3}
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {p.notches.map((n, i) => (
            <line
              key={i}
              x1={n[0]}
              y1={n[1]}
              x2={n[0] + n[2] * 0.8}
              y2={n[1] + n[3] * 0.8}
              stroke="#1e8449"
              strokeWidth={3}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
      ))}
      {fig.arrow && (
        <path
          d={pathD(fig.arrow, false)}
          fill="none"
          stroke="#1f5fbf"
          strokeWidth={2}
          markerEnd={`url(#${id})`}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}
