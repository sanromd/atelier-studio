# NOTES

## Handoff
- Goal: build atelier-studio, a web app that turns inspiration into sewing patterns on the folk-dress-atelier engine; children's dresses first.
- Status: plan written (docs/plan.md) and open as a pull request for the owner's review. No app code yet.
- Completed work (evidence): plan with architecture, data model, component library, vision stages, palettes, phases, first milestone, licence, open questions, and risks; licences (MIT, CC BY 4.0) decided by the owner on 29 December 2026 and added; CONTRIBUTING.md with DCO sign-off and an AGPL-3.0 relicensing clause.
- Failed approaches: none yet. The Pyodide CDN (cdn.jsdelivr.net) was not reachable from the cloud environment, so the Pyodide download size was not measured.
- Open issues: the eight open questions in docs/plan.md section 10 (framework, pilot wearer, components, detector training, Claude in the app, interface language, sharing, Fashionpedia rights).
- Assumptions: Svelte 5 with Vite; GitHub Pages hosting; Pyodide in a Web Worker; Apache 2.0 segmentation models (MobileSAM, SAM 2.1 tiny).
- Next steps: owner reviews the plan and answers the open questions; then phase 1 (studio shell, plan section 8.1).

## Journal
- 2026-12-29: Repository created by the owner. Plan, CLAUDE.md, NOTES.md, README, CONTRIBUTING, and licence files added on branch claude/project-thread-1yqdsp.
