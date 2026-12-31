// Acceptance fixture (plan section 10.2): a board with 5 images, 8 regions, and a 5-colour palette.
import { blankSpec, setComponent } from "../../src/design/spec";
import { png } from "../png";
import type { Wearer } from "../../src/model/measurements";
import { newItem, newProject, newRegion, type ElementType, type Project } from "../../src/model/project";
import type { ImageStore } from "../../src/model/images";

export const WEARER: Wearer = {
  id: "w-accept",
  label: "Child A",
  values: {
    height: { value: 116, source: "tape", status: "confirmed", date: "2026-12-30" },
    chest: { value: 61, source: "tape", status: "confirmed", date: "2026-12-30" },
    waist: { value: 56.5, source: "tape", status: "confirmed", date: "2026-12-30" },
    neck: { value: 27.5, source: "estimate", status: "suggested", date: "2026-12-30" },
  },
  history: [],
};

const tri = (a: number): [number, number][] => [
  [0.1 + a, 0.1],
  [0.4 + a, 0.12],
  [0.25 + a, 0.45],
];

/** The fixture project; its five images are put into `store`. */
export async function acceptanceProject(store: ImageStore): Promise<Project> {
  const p = newProject("Parade dress");
  p.freedom = "open";
  p.wearerId = WEARER.id;
  p.design = "D3";
  p.spec = setComponent(blankSpec("P1", "Parade dress", "cotton lawn, ivory"), "A", "skirt", "circle");
  p.equipment = { machine: true, overlocker: false, coverstitch: false, hand: true };
  p.fabricWidths = { "cotton lawn, ivory": 150 };
  const kinds = ["photo", "photo", "sketch", "swatch", "photo"] as const;
  const colours: [number, number, number][] = [
    [164, 22, 26],
    [30, 123, 74],
    [240, 240, 240],
    [111, 168, 220],
    [242, 150, 30],
  ];
  kinds.forEach((kind, i) => {
    const id = `img${i + 1}`;
    void store.put(id, new Blob([png(8, 6, colours[i]) as BlobPart], { type: "image/png" }));
    const it = newItem(kind, 40 + i * 260, 40, {
      id,
      mime: "image/png",
      width: 8,
      height: 6,
      name: `inspiration-${i + 1}.png`,
    });
    it.note = `note for image ${i + 1}`;
    p.items.push(it);
  });
  const regions: [number, ElementType, string][] = [
    [0, "neckline", "square neckline"],
    [0, "sleeve", "wide band on the sleeve"],
    [1, "skirt", "full skirt with two tiers"],
    [1, "hem", "scalloped hem"],
    [1, "trim", "zigzag braid"],
    [2, "collar", "flat round collar"],
    [2, "motif", "flower spray on the bodice"],
    [3, "colour", "ground of the swatch"],
  ];
  regions.forEach(([k, t, note], j) => {
    const it = p.items[k];
    const r = newRegion(
      it.regions.length + 1,
      j % 2 ? "freehand" : "polygon",
      tri(j * 0.05),
      j % 2 ? tri(j * 0.05) : [],
    );
    r.elementType = t;
    r.note = note;
    if (t === "motif") r.widthMm = 80;
    if (t === "colour") r.colour = "#6fa8dc";
    it.regions.push(r);
  });
  const text = newItem("text", 40, 400);
  text.text = "The skirt should swing when she turns";
  text.note = "from our chat";
  p.items.push(text);
  p.palette = [
    { id: "s1", name: "cochineal", hex: "#a4161a", role: "skirt", source: "preset", status: "confirmed" },
    { id: "s2", name: "emerald", hex: "#1e7b4a", role: "bodice", source: "preset", status: "confirmed" },
    { id: "s3", name: "ivory", hex: "#f2ead8", role: "blouse", source: "wheel", status: "confirmed" },
    { id: "s4", name: "celeste", hex: "#6fa8dc", role: "trim", source: "sampled", status: "proposed" },
    { id: "s5", name: "marigold", hex: "#f2961e", role: "", source: "wheel", status: "proposed" },
  ];
  p.briefLines = [
    { id: "b1", section: "Occasion", tag: "client", key: "event", value: "school parade, outdoor, June" },
    { id: "b2", section: "Must avoid", tag: "client", key: "avoid", value: "black" },
  ];
  return p;
}
