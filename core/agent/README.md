# core/agent

The Agent core: an agent, and where it works.

## Owns

- The agent, and the rule that places one on a running machine: `agent`, living and minimal.
- The nouns declared and still empty: `project`, `skill`, `team`.

## Never

- A machine: it asks `core/machine` through its contract.
- A feature the product can lose: it is an extension, in `extensions/`.
