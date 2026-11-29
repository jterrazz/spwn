# spaces/machine

The Machine space, the bricks that build and run machines.

## Owns

- The machine and everything that is true of one: its state, its settings, its accounts, its disk, its ports, the file it is built from.
- The technologies that reach a machine, each behind a port of the brick that needs it.

## Never

- An agent, a project or a team: they go to `spaces/agent/`, which may need a machine; a machine never needs an agent.
- A noun that exists with no machine (a board, a journal): it goes to `primitives/`.
- The value of a setting, a kit or a template someone installs: it goes to `store/`, as data.
- The list of what the program links: it goes to `apps/`.
