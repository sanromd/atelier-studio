# NOTES

## Handoff
- Goal: build atelier-studio, a web app that turns inspiration into sewing patterns on the folk-dress-atelier engine; children's dresses first.
- Status: plan revision 2 (docs/plan.md) is open as a pull request for the owner's review. Revision 1 was merged on 30 December 2026. No app code yet.
- Completed work (evidence): revision 1 merged (PR #1). Revision 2 adds React, English-first i18n, Cloudflare Pages hosting, Windows and Linux targets, three output modes (A4 tiles, large-format sheets laid out by the user, multi-piece projector with a Notch-inspired cutting workflow), sewing outputs, assembly steps with figures, tolerances, the review's phase order (1a, E1, 1b, pilot before vision), the golden-file regression rule, and the licence allowlist extension.
- Engine facts (read at folk-dress-atelier 937d298): per-edge seam allowance, notches, grainline, fold edges, internal lines, A4 tiles with a 10 cm test square, and yardage already exist. Gaps: seam types, notch kind and pairs, structured cut records, ease table, codes instead of English strings, assembly figures, plotter roll width (sheets are 132 to 197 cm wide).
- Failed approaches: none. cdn.jsdelivr.net was not reachable earlier; the npm registry gave the Pyodide package size (13.9 MB unpacked, version 314.0.8).
- Open issues: none in plan section 13. Answered: the pilot user has an overlocker; large prints go to print houses at about A0, sheets laid out by the user; all body measurements are user inputs, with size-table values only as suggestions. Hosting is settled: Cloudflare Pages with Git integration; the owner connects the repository once 1a has a build.
- Assumptions: React with Vite; Pyodide in a Comlink worker; Cloudflare Pages with a `_headers` file; vision deferred until the pilot asks for it.
- Next steps: owner reviews revision 2 and answers section 13; then milestone 1a and engine refactor E1 (plan section 10).

## Journal
- 2026-12-29: Repository created by the owner. Plan revision 1, CLAUDE.md, NOTES.md, README, CONTRIBUTING, and licence files added (PR #1).
- 2026-12-30: PR #1 merged. Owner chose React, English first, any free host, Windows and Linux, the three output modes, assembly instructions with figures, and allowances and tolerances. An independent review was folded in. Owner asked to use Notch (Good Morning Pins) as inspiration for the projector. Revision 2 written on branch claude/project-thread-aozc69 (PR #2). Owner created a Cloudflare account; plan set to Cloudflare Pages Git integration, no API token. Owner: overlocker available; print houses at about A0; user chooses pieces per sheet and sheet size. Owner: all body measurements are user inputs, not hard-coded; standard height sizes (6 cm steps, Ottobre charts) prefill suggestions.
