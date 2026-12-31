// Turn the engine's answer (dressgen.api: codes with values) into the app's types, rendering every code
// through i18next (src/i18n). The geometry passes through unchanged.
import { tt } from "../i18n";
import type { ApiDraft, ApiMeta, ApiPiece, Draft, EngineMeta, Piece } from "./types";

export function adaptPiece(p: ApiPiece, seamNames: Record<string, string> = {}): Piece {
  return {
    code: p.code,
    name: tt(p.name),
    garment: p.garment,
    cut: tt(p.cut.text),
    cutRecord: {
      count: p.cut.n,
      mirror: p.cut.mirror,
      onFold: p.cut.fold,
      bias: p.cut.bias,
      lining: p.cut.lining,
      interfacing: p.cut.interfacing,
      nap: p.cut.nap,
    },
    fabric: p.fabric,
    note: tt(p.note),
    sa: tt(p.sa_summary),
    bounds: p.bounds,
    outline: p.cutting,
    sewing: p.sewing,
    edges: p.edges.map((e) => ({
      name: e.name,
      label: tt(e.label),
      pts: e.pts,
      sa: e.sa,
      fold: e.fold,
      length: e.length,
      seam: e.seam,
      seamName: seamNames[e.seam] ?? e.seam,
      notches: e.notches.flatMap((n) => n.marks),
      notchGroups: e.notches.map((n) => ({ id: n.id, kind: n.kind, marks: n.marks, mate: n.mate })),
    })),
    lines: p.lines,
    grain: p.grain,
    marks: p.marks,
    labels: p.labels.map((l) => ({ text: tt(l.text), x: l.x, y: l.y, size: l.size })),
  };
}

export function adaptDraft(d: ApiDraft, seamNames: Record<string, string> = {}): Draft {
  return {
    design: d.design.id,
    title: d.design.title,
    countries: d.design.countries,
    size: d.size,
    measurements: Object.fromEntries(
      Object.entries(d.measurements).map(([k, m]) => [
        k,
        { label: tt(m.label), how: tt(m.how), value: m.value, source: m.source, required: m.required },
      ]),
    ),
    warnings: d.warnings.map(tt),
    checks: d.checks.map((c) => ({ ok: c.ok, text: tt(c.text) })),
    seamChecks: d.seam_checks.map((c) => ({ garment: c.garment, ok: c.ok, text: tt(c.text) })),
    assemblyChecks: d.assembly_checks.map((c) => ({ ok: c.ok, text: tt(c.text) })),
    tolerances: d.tolerances.map((r) => ({
      garment: r.garment,
      measure: r.measure,
      basis: r.basis,
      margin: r.margin_cm,
      worst: r.worst_cm,
      rss: r.rss_cm,
      ok: r.ok,
      text: tt(r.text),
    })),
    flags: d.flags.map((f) => ({ severity: f.severity, text: tt(f.text) })),
    pieces: d.pieces.map((p) => adaptPiece(p, seamNames)),
    seams: d.seams,
    ease: d.ease.map((e) => ({
      garment: tt(e.garment_text),
      location: tt(e.location_text),
      body: e.body_cm,
      ease: e.ease_cm,
      finished: e.finished_cm,
      ratio: e.ratio,
    })),
    fabrics: d.fabric.map((f) => ({
      fabric: f.fabric,
      width_cm: f.width_cm,
      width_source: f.width_source,
      shrinkage_pct: f.shrinkage_pct,
      length_cm: f.length_cm,
      buy_m: f.buy_m,
    })),
    placements: d.placements.map((pl) => ({
      piece: pl.piece,
      key: pl.key,
      kind: pl.kind,
      scale: pl.scale,
      fits: pl.fits,
      anchor: tt(pl.anchor),
      repeat: tt(pl.repeat),
      note: tt(pl.note),
      transfer: pl.transfer,
    })),
    assembly: d.assembly.map((s) => ({
      n: s.n,
      id: s.id,
      garment: s.garment,
      group: s.group,
      text: tt(s.text),
      pieces: s.pieces,
      joins: s.joins,
      seam: s.seam ?? null,
      figure: s.figure,
    })),
    flat: d.flat,
    spec: d.spec,
    notions: d.notions,
  };
}

/** Seam type key -> name, from the engine's meta. */
export function seamNames(m: ApiMeta): Record<string, string> {
  return Object.fromEntries(m.seam_types.map((s) => [s.key, tt(s.name)]));
}

export function adaptMeta(m: ApiMeta): EngineMeta {
  const standard: Record<string, Record<string, number>> = {};
  for (const [h, row] of Object.entries(m.chart.rows)) {
    standard[h] = { height: Number(h), ...m.chart.estimates[h] };
    m.chart.columns.forEach((c, i) => (standard[h][c] = row[i]));
  }
  return {
    designs: m.designs.map((d) => ({ id: d.id, title: d.title, countries: d.countries })),
    sizes: m.precomputed,
    measurements: m.measurements.map((f) => ({
      key: f.key,
      label: tt(f.label),
      how: tt(f.how),
      required: f.required,
      range: f.range.length === 2 ? [f.range[0], f.range[1]] : null,
    })),
    standard,
    equipment: m.equipment.map((e) => ({ key: e.key, default: e.default, label: tt(e.label) })),
    seamFinishes: m.seam_finishes.map((f) => ({ garment: tt(f.garment), text: tt(f.text) })),
    engine_files: m.engine_files,
  };
}
