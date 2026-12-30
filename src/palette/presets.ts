// Palette presets (plan section 11): the folk palettes of the atelier's example designs, and four seasonal
// palettes. The seasonal colours are the app's own picks (inferred), not taken from a source.
import extras from "../data/engine-extras.json";

export interface PresetColour {
  name: string;
  hex: string;
}
export interface Preset {
  id: string;
  /** i18n key of the preset name, with values. */
  label: { key: string; values?: Record<string, string> };
  colours: PresetColour[];
}

const folk: Preset[] = extras.palettes.map((p) => ({
  id: `folk-${p.id}`,
  label: { key: "palette.presetFolk", values: { id: p.id, title: p.title, countries: p.countries.join(" + ") } },
  colours: p.colours.map((c) => ({ name: c.name.replace(/_/g, " "), hex: c.hex })),
}));

const seasonal: Preset[] = [
  {
    id: "season-spring",
    label: { key: "palette.presetSpring" },
    colours: [
      { name: "blossom pink", hex: "#f4a7b9" },
      { name: "leaf green", hex: "#7cb342" },
      { name: "primrose", hex: "#f7d046" },
      { name: "sky", hex: "#8ec5e8" },
      { name: "cream", hex: "#f6efdc" },
    ],
  },
  {
    id: "season-summer",
    label: { key: "palette.presetSummer" },
    colours: [
      { name: "poppy", hex: "#d7263d" },
      { name: "cornflower", hex: "#3f6fd1" },
      { name: "wheat", hex: "#e9c46a" },
      { name: "meadow", hex: "#4c9a2a" },
      { name: "linen", hex: "#efe6d2" },
    ],
  },
  {
    id: "season-autumn",
    label: { key: "palette.presetAutumn" },
    colours: [
      { name: "rust", hex: "#b5532a" },
      { name: "mustard", hex: "#d4a017" },
      { name: "olive", hex: "#6b7a2a" },
      { name: "plum", hex: "#6d2e46" },
      { name: "oat", hex: "#e8dcc4" },
    ],
  },
  {
    id: "season-winter",
    label: { key: "palette.presetWinter" },
    colours: [
      { name: "holly red", hex: "#9b1b30" },
      { name: "pine", hex: "#1f4d3a" },
      { name: "midnight", hex: "#1d2f6f" },
      { name: "snow", hex: "#f7f7f2" },
      { name: "silver grey", hex: "#a7a9ac" },
    ],
  },
];

export const PRESETS: Preset[] = [...folk, ...seasonal];
