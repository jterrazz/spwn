# ui

What every surface is drawn with, which knows no space.

| To change                             | Start with                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------------- |
| A reusable visual element             | [Components](components/README.md)                                           |
| The proposed source of design values  | [Theme](theme/README.md)                                                     |
| How a particular machine page behaves | [Desktop window](../app/desktop/src/infrastructure/inbound/window/README.md) |

## Owns

- Components, styles and the states they can display.

## Never

- Queries an engine or decides which operation a user may run.
- Takes ownership of a feature's data to draw it.
