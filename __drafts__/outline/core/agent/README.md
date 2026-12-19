# core/agent

The Agent core: an agent, and where it works.

| Brick     | Status  | Is                                                          |
| --------- | ------- | ----------------------------------------------------------- |
| `agent`   | living  | an agent, and the rule that places one on a running machine |
| `skill`   | outline | the skills an agent is given                                |
| `team`    | outline | a team: a chief, its workers, who answers to whom           |
| `sandbox` | outline | the closed place an agent works in                          |

## Owns

- The agent, and the rule that places one on a running machine.
- The nouns an agent has with no extension added: its skills, its team, its sandbox.

## Never

- A machine: it asks `core/machine` through its contract.
- A project: it is a brick of the OS space, `core/os/project`, which leans on this one.
- A feature the product can lose: it is an extension, in `extensions/`.
- The runtime an agent thinks with: it is an extension, one per technology.
