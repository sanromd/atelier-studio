// Cut record read from the engine's cut text ("Cut 2 (mirror)", "Cut 1 on fold", "Cut 4 (one per quarter)").
// Engine work E1 gives a structured record; until then the app reads the text, as layout.copies() does.

export interface CutRecord {
  count: number;
  mirror: boolean;
  onFold: boolean;
  bias: boolean;
}

export function parseCut(text: string): CutRecord {
  const m = /cut\s+(\d+)/i.exec(text);
  return {
    count: m ? Math.max(1, parseInt(m[1], 10)) : 1,
    mirror: /mirror/i.test(text),
    onFold: /on (the )?fold/i.test(text),
    bias: /bias/i.test(text),
  };
}
