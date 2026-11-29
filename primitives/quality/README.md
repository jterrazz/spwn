# quality

The lint, format and architecture rules a repository is judged by.

## Contract

- Owns: the rules about source code, their configuration, their fixers, and the module a stranger installs alone.
- Imports: nothing of the product.
- Imported by: any repository that installs the module; no brick.
