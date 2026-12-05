# design-system

The tokens and the contract of one family of shapes, from which every theme is generated.

## Contract

- Owns: the tokens, the shapes a component must have, the generator of a theme, and the package a stranger installs alone.
- Imports: nothing of the product.
- Imported by: `ui/theme`, which is one generated theme; any repository that installs the package.
