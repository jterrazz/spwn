# skill

The skills an agent is given, listed and installed.

## Contract

- Owns: a skill of a project, its file, and the kind `skill` of the store.
- Imports: `core/kernel`, `core/extension`, and `project` through its contract.
- Imported by: a program, which composes it.
- For an extension: nothing; the skill of a call is generated from its declaration, and an extension writes none.
