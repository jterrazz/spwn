# core/agent

The Agent core: an agent, and where it works.

| Brick     | Status  | Is                                                                  |
| --------- | ------- | ------------------------------------------------------------------- |
| `agent`   | living  | an agent, and the rule that places one on a running machine         |
| `project` | outline | the project an agent works in, declared at the root of a repository |
| `skill`   | outline | the skills an agent is given                                        |
| `team`    | outline | the teams of a project: a chief, its workers, who answers to whom   |

## Owns

- The agent, and the rule that places one on a running machine.
- The nouns an agent has with no extension added: its project, its skills, its team.

## Never

- A machine: it asks `core/machine` through its contract.
- A feature the product can lose: it is an extension, in `extensions/`.
- The runtime an agent thinks with: it is an extension, one per technology.
