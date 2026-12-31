// Live front flat of the project's design (engine `flat`, cm, y down), coloured from the project palette.
import type { Flat } from "../engine/types";
import type { Swatch } from "../model/project";
import { garmentColours } from "./colours";
import { pathD } from "../pattern/geometry";

const LINE: Record<string, { stroke: string; width: number; dash?: string }> = {
  body: { stroke: "#333", width: 1.2 },
  lace: { stroke: "#777", width: 0.8 },
  seam: { stroke: "#555", width: 0.8, dash: "4,3" },
  gather: { stroke: "#666", width: 0.6 },
  fold: { stroke: "#666", width: 0.6, dash: "2,2" },
  edge: { stroke: "#444", width: 1 },
  button: { stroke: "#333", width: 1 },
  dot: { stroke: "#333", width: 1 },
  hook: { stroke: "#333", width: 1.4 },
};

export function FlatSvg({ flat, palette }: { flat: Flat; palette: Swatch[] }) {
  const [x0, y0, x1, y1] = flat.bounds;
  const m = 2;
  const colours = garmentColours(flat, palette);
  return (
    <svg
      className="flat"
      viewBox={`${x0 - m} ${y0 - m} ${x1 - x0 + 2 * m} ${y1 - y0 + 2 * m}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      data-testid="flat"
    >
      {flat.shapes.map((s, i) => {
        const st = LINE[s.kind] ?? LINE.edge;
        const fill = s.closed ? (s.kind === "lace" ? "#fbfaf6" : (colours[s.garment] ?? "#eee")) : "none";
        return (
          <path
            key={i}
            d={pathD(s.pts, s.closed)}
            fill={fill}
            stroke={st.stroke}
            strokeWidth={st.width}
            strokeDasharray={st.dash}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
}
