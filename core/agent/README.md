# spaces/agent

The Agent space, the bricks that run agents, which may need a machine.

## Owns

- The agent and everything that is true of one: its identity, its mind, its skills, its team, the project it works in.
- The rules that tie an agent to a machine, asked of the Machine space through its contracts.

## Never

- A fact about a machine (its state, its settings): it is asked of the brick of `spaces/machine/` that owns it, never copied.
- A way to reach a machine (a process, a socket): it stays behind the ports of `spaces/machine/`.
- What steers the work of many agents (a wiki, a workflow): it goes to `spaces/os/`.
