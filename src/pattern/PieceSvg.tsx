import type { Piece } from "../engine/types";
import { STYLES, type Shape } from "./drawing";
import { pathD } from "./geometry";

/** A piece on screen, fitted to its box. Line widths are in screen pixels. */
export function PieceSvg({ piece, shapes, className }: { piece: Piece; shapes: Shape[]; className?: string }) {
  const [x0, y0, x1, y1] = piece.bounds;
  const m = 1;
  return (
    <svg
      className={className}
      viewBox={`${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`${piece.code} ${piece.name}`}
    >
      <ShapesSvg shapes={shapes} />
    </svg>
  );
}

export function ShapesSvg({ shapes, scale = 2 }: { shapes: Shape[]; scale?: number }) {
  return (
    <>
      {shapes.map((s, i) => {
        if (s.type === "text")
          return (
            <text
              key={i}
              x={s.at[0]}
              y={s.at[1]}
              fontSize={s.size}
              textAnchor={s.anchor ?? "middle"}
              fontWeight={s.bold ? "bold" : undefined}
              fill={s.color ?? "#111"}
            >
              {s.text}
            </text>
          );
        const st = STYLES[s.kind];
        const common = {
          stroke: st.color,
          strokeWidth: st.widthMm * scale,
          strokeDasharray: st.dashMm?.map((d) => d * scale).join(","),
          vectorEffect: "non-scaling-stroke" as const,
        };
        if (s.type === "circle") return <circle key={i} cx={s.c[0]} cy={s.c[1]} r={s.r} fill="none" {...common} />;
        return <path key={i} d={pathD(s.pts, s.closed)} fill={s.closed && st.fill ? st.fill : "none"} {...common} />;
      })}
    </>
  );
}
