# project

The project an agent works in, its declaration at the root of a repository, read, checked and built.

## Contract

- Owns: the declaration of a project, the rules that check it, what it is built into for the runtime of an agent, and the kinds `project` and `tool` of the store.
- Imports: `core/kernel`, `core/extension`, and `core/machine` and `core/agent` through their contracts.
- Imported by: a program, which composes it; no brick of a space below.
- For an extension: the runtime an agent thinks with, one per technology; no concept of the API holds it yet.

It is a brick of the OS space, shown under Studio: a project puts machines, agents and primitives together, so the Agent space no longer holds it.
