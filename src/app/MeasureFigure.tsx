import type { ReactElement } from "react";

// Where the tape goes: a plain front view of a child, drawn for the app, with the measurement in red.
const MARKS: Record<string, ReactElement> = {
  height: <path d="M92 8 V232" strokeDasharray="4 3" />,
  chest: <ellipse cx="60" cy="78" rx="22" ry="4" />,
  waist: <ellipse cx="60" cy="104" rx="18" ry="3.5" />,
  hip: <ellipse cx="60" cy="124" rx="21" ry="4" />,
  back_waist: <path d="M60 50 V104" />,
  arm: <path d="M80 62 L92 118" />,
  shoulder: <path d="M66 56 L80 62" />,
  outside_leg: <path d="M80 104 V232" />,
  neck: <ellipse cx="60" cy="52" rx="7" ry="2.5" />,
  upper_arm: <ellipse cx="85" cy="80" rx="6" ry="2" transform="rotate(65 85 80)" />,
  wrist: <ellipse cx="92" cy="118" rx="4" ry="1.5" transform="rotate(65 92 118)" />,
  head: <ellipse cx="60" cy="28" rx="15" ry="4" />,
  skirt_length: <path d="M30 104 V180" />,
};

export function MeasureFigure({ field, label }: { field: string; label: string }) {
  return (
    <svg viewBox="0 0 120 240" className="figure" role="img" aria-label={label}>
      <g fill="none" stroke="#777" strokeWidth="1.5">
        <circle cx="60" cy="28" r="16" />
        <path d="M54 44 V52 H66 V44" />
        <path d="M40 60 Q60 52 80 60 L78 104 Q81 118 82 126 L76 232 H64 L61 140 H59 L56 232 H44 L38 126 Q39 118 42 104 Z" />
        <path d="M40 60 L28 118" />
        <path d="M80 60 L92 118" />
      </g>
      <g fill="none" stroke="#c01c28" strokeWidth="2.5">
        {MARKS[field]}
      </g>
    </svg>
  );
}
