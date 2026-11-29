# project

The project an agent works in, its declaration at the root of a repository, read, checked and built.

## Contract

- Owns: the declaration of a project, the rules that check it, what it is built into for the runtime of an agent, and the kinds `project` and `tool` of the store.
- Imports: `core/kernel`, `core/extension`, and `core/machine` through its contracts.
- Imported by: `skill` and `team`, through its contract.
- For an extension: the runtime an agent thinks with, one per technology; no concept of the API holds it yet.
