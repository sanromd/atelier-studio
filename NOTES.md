# NOTES

## Handoff
- Goal: build atelier-studio, a web app that turns inspiration into sewing patterns on the folk-dress-atelier engine; children's dresses first.
- Status: the plan (docs/plan.md) is in PR #2 for the owner's review. No app code yet.
- Completed work (evidence): plan covering React front end, Cloudflare Pages hosting, data model, sewing outputs, user-entered measurements with standard-size suggestions, assembly instructions with figures, A4, large-format, and projector outputs, component library, phases, and licences; engine facts read at folk-dress-atelier 937d298 (plan section 3).
- Failed approaches: none. cdn.jsdelivr.net is not reachable from the cloud environment; use the npm registry for package metadata.
- Open issues: none. Later decisions wait for the pilot (plan section 13).
- Assumptions: Pyodide in a Comlink worker; Cloudflare Pages with a `_headers` file; vision stages only if the pilot asks for them.
- Next steps: owner reviews and merges PR #2; then milestone 1a and engine work E1 (plan section 10).

## Journal
- 2026-12-29: Repository created by the owner. Plan revision 1, CLAUDE.md, NOTES.md, README, CONTRIBUTING, and licence files added (PR #1).
- 2026-12-30: PR #1 merged. Owner chose React, English first, any free host, Windows and Linux, the three output modes, assembly instructions with figures, and allowances and tolerances. An independent review was folded in. Owner asked to use Notch (Good Morning Pins) as inspiration for the projector. Revision 2 written on branch claude/project-thread-aozc69 (PR #2). Owner created a Cloudflare account; plan set to Cloudflare Pages Git integration, no API token. Owner: overlocker available; print houses at about A0; user chooses pieces per sheet and sheet size. Owner: all body measurements are user inputs, not hard-coded; standard height sizes (6 cm steps, Ottobre charts) prefill suggestions.
