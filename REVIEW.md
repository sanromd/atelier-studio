# Review checklist

The code-reviewer agent applies this list to every code or UI change. The rules behind items 2 to 7 and 9 are in CLAUDE.md.

1. **Correctness:** the change does what the task asks, handles empty, invalid, and boundary input, and has a unit test for each new behaviour or fixed fault.
2. **Scope:** nothing beyond docs/plan.md; no edits inside `engine/`.
3. **Text:** every user-facing string is an i18next key; engine output stays codes with parameters.
4. **Workers:** each Web Worker is a module-level singleton, never created in a component.
5. **Privacy:** nothing leaves the device without an explicit user action that names what is sent.
6. **Units and accuracy:** cm in the interface and pattern code, mm in SVG output, A4; the print and projector tolerances still hold.
7. **Safety and estimates:** safety flags stay visible; a model estimate stays a proposal and never overwrites a tape measurement.
8. **Accessibility:** every control has a label and works from the keyboard with visible focus; text contrast is at least 4.5:1; colour is never the only signal.
9. **Licences:** each new dependency, model, font, or dataset has an allowed licence and an entry in THIRD_PARTY.md.
10. **Performance:** the first-load budget still passes; heavy views load on first use.
