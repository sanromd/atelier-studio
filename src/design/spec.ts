// Editing a garment spec (engine docs/spec.md) against the component catalogue. Pure functions: the Design view
// calls them and stores the result in the project. The engine validates the spec again when it drafts.
import { tt } from "../i18n";
import type { ApiComponent, ApiComponents, ApiParam, ApiText, Spec, SpecComponent, SpecGarment } from "../engine/types";

const text = (code: string, values: ApiText["values"] = {}): ApiText => ({ code, values });
const compText = (slot: string, type: string): ApiText => text(`component.${slot}.${type}`);

/** Component types of a blank dress: the first choice in each slot that the D1 to D4 drafting already uses
 *  where there is one (inferred defaults; every type can be changed). */
const BLANK_DRESS: Record<string, string> = {
  bodice: "fitted",
  neckline: "round",
  collar: "none",
  sleeve: "puff_short",
  waist: "plain",
  skirt: "gathered",
  hem: "plain",
  closure: "back_buttons",
};

/** A new spec with one dress. `id` starts the piece codes ("P1" -> P1-A-1). */
export function blankSpec(id: string, title: string, fabric: string): Spec {
  return {
    spec: 1,
    id,
    title,
    length: "midi",
    garments: [
      {
        code: "A",
        kind: "dress",
        fabric,
        components: Object.entries(BLANK_DRESS).map(([slot, type]) => ({ slot, type })),
      },
    ],
    fabrics: [[fabric, "dress"]],
  };
}

export function findComponent(cat: ApiComponents, slot: string, type: string): ApiComponent | undefined {
  return cat.components.find((c) => c.slot === slot && c.type === type);
}

/** Components that fit a slot of a garment kind, in catalogue order. */
export function choices(cat: ApiComponents, kind: string, slot: string): ApiComponent[] {
  return cat.components.filter((c) => c.slot === slot && c.kinds.includes(kind));
}

/** The value of a parameter: the spec's value, or the component's default. */
export function paramValue(c: SpecComponent | undefined, p: ApiParam): number | string | boolean {
  const v = c?.params?.[p.key];
  return v === undefined ? p.default : v;
}

/** Clamp a number to a parameter's range and step (the engine clamps too; the app shows the value it uses). */
export function clampParam(p: ApiParam, v: number): number {
  let x = v;
  if (p.min !== undefined) x = Math.max(p.min, x);
  if (p.max !== undefined) x = Math.min(p.max, x);
  if (p.step) x = Math.round((x - (p.min ?? 0)) / p.step) * p.step + (p.min ?? 0);
  return Math.round(x * 1000) / 1000;
}

function mapGarment(spec: Spec, code: string, f: (g: SpecGarment) => SpecGarment): Spec {
  return { ...spec, garments: spec.garments.map((g) => (g.code === code ? f(g) : g)) };
}

/** Put a component type in a slot (or empty an optional slot with type ""). Parameters start at their defaults;
 *  the piece code, fabric, and name of the old component stay. */
export function setComponent(spec: Spec, garment: string, slot: string, type: string): Spec {
  return mapGarment(spec, garment, (g) => {
    const old = g.components.find((c) => c.slot === slot);
    const rest = g.components.filter((c) => c.slot !== slot);
    if (!type) return { ...g, components: rest };
    const keep: Partial<SpecComponent> = {};
    if (old?.code) keep.code = old.code;
    if (old?.fabric) keep.fabric = old.fabric;
    if (old?.name) keep.name = old.name;
    const next = { slot, type, ...keep };
    const at = g.components.findIndex((c) => c.slot === slot);
    const components = at < 0 ? [...rest, next] : g.components.map((c, i) => (i === at ? next : c));
    return { ...g, components };
  });
}

/** Set one parameter of the component in a slot. */
export function setParam(
  spec: Spec,
  garment: string,
  slot: string,
  key: string,
  value: number | string | boolean,
): Spec {
  return mapGarment(spec, garment, (g) => ({
    ...g,
    components: g.components.map((c) =>
      c.slot === slot ? { ...c, params: { ...(c.params ?? {}), [key]: value as number | string } } : c,
    ),
  }));
}

/** Set a garment's fabric (and the fabric table line that names it). */
export function setFabric(spec: Spec, garment: string, fabric: string): Spec {
  const g = spec.garments.find((x) => x.code === garment);
  const next = mapGarment(spec, garment, (x) => ({ ...x, fabric }));
  if (!g) return next;
  const fabrics = (spec.fabrics ?? []).map(([f, use]) =>
    f === g.fabric ? ([fabric, use] as [string, string]) : [f, use],
  );
  return { ...next, fabrics: fabrics as [string, string][] };
}

/** Problems the app can see before it drafts, as engine text codes (the same codes `spec.validate` gives):
 *  a required slot that is empty, and components that do not combine. */
export function problems(spec: Spec, cat: ApiComponents): ApiText[] {
  const out: ApiText[] = [];
  for (const g of spec.garments) {
    const kind = cat.kinds.find((k) => k.key === g.kind);
    if (!kind) {
      out.push(text("spec.kind", { kind: g.kind }));
      continue;
    }
    const slots = Object.fromEntries(g.components.map((c) => [c.slot, c.type]));
    for (const s of kind.slots)
      if (s.required && !slots[s.key]) out.push(text("spec.slot_missing", { kind: kind.label, slot: s.label }));
    for (const [slot, type] of Object.entries(slots)) {
      const comp = findComponent(cat, slot, type);
      if (!comp) continue;
      for (const [s2, bad] of Object.entries(comp.excludes))
        if (slots[s2] && bad.includes(slots[s2]))
          out.push(text("spec.excludes", { a: compText(slot, type), b: compText(s2, slots[s2]) }));
      for (const [s2, ok] of Object.entries(comp.needs))
        if (slots[s2] && !ok.includes(slots[s2]))
          out.push(text("spec.needs", { a: compText(slot, type), b: compText(s2, slots[s2]) }));
    }
  }
  return out;
}

/** A spec read from a project file is usable when it has the format version and garments with components. */
export function isSpec(v: unknown): v is Spec {
  if (!v || typeof v !== "object") return false;
  const s = v as Record<string, unknown>;
  return (
    s.spec === 1 &&
    typeof s.id === "string" &&
    Array.isArray(s.garments) &&
    s.garments.every(
      (g: unknown) =>
        !!g &&
        typeof (g as SpecGarment).code === "string" &&
        typeof (g as SpecGarment).kind === "string" &&
        Array.isArray((g as SpecGarment).components),
    )
  );
}

/** Garment code -> "A Dress" (code and kind) from the spec; the code alone when the spec does not have it. */
export function garmentLabel(spec: Spec, code: string | null): string {
  const g = spec.garments.find((x) => x.code === code);
  return g ? `${g.code} ${tt({ code: `kind.${g.kind}`, values: {} })}` : (code ?? "");
}
