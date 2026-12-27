# theme

The generated values of `design-system`, the palette of the window everywhere.

## Contract

- Owns: the proposed palette, type and spacing values.
- Imports: nothing.
- Imported by: no runtime code.

[Components](../components/brick.yaml) declares the dependency. The intent
is to generate these values together and change their source, never the
output.

The [declaration](brick.yaml) reserves the unit. Its proposed
[generator](../../../__drafts__/outline/primitives/design-system/README.md)
is also a draft. No generated stylesheet ships from here.
The [component package](../components/README.md) holds the styles the window uses.
