# packages/ui

What every surface is drawn with, which knows no space.

| To change                             | Start with                                                                       |
| ------------------------------------- | -------------------------------------------------------------------------------- |
| A reusable visual element             | [Components](components/README.md)                                               |
| The proposed source of design values  | [Theme](theme/README.md)                                                         |
| How a particular machine page behaves | [Desktop window](../../apps/desktop/src/infrastructure/inbound/window/README.md) |

## Owns

- Components, shared styles and the states they can display. The proposed
  [theme](theme/README.md) supplies no generated styles yet.

## Never

- Queries an engine or decides which operation a user may run.
- Takes ownership of a feature's data to draw it. The host requests
  the document. Put a machine row or other product-specific component
  in its owner's display. Put business rules in that unit's domain.
