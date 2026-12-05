# components

The generic components every display is drawn with.

## Contract

- Owns: the components with no product noun in their name: a row, a list, a badge, a panel, a chart.
- Imports: `ui/theme`.
- Imported by: every `display/`, and the hosts that draw them.
