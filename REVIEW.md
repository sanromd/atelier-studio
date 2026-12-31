# Review checklist

The code-reviewer agent applies this list, and every rule in CLAUDE.md, to every code or UI change.

1. **Correctness:** the change does what the task asks, handles empty, invalid, and boundary input, and has a unit test for each new behaviour or fixed fault.
2. **Accessibility:** every control has a label and works from the keyboard with visible focus; text contrast is at least 4.5:1; colour is never the only signal.
3. **Performance:** the first-load budget still passes; heavy views load on first use.
