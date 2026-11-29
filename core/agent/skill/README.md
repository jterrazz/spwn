# skill

The skills an agent is given, listed and installed.

## Contract

- Owns: a skill of a project, its file, and the kind `skill` of the store.
- Imports: `core/kernel` and `core/extension`; never the project, which is a brick of the OS space above.
- Imported by: a program, which composes it.
- For an extension: nothing; the skill of a call is generated from its declaration, and an extension writes none.
