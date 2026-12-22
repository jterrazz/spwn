# One MCP server per machine

This proposal would let an agent on your Mac ask one machine which guides and tools it offers.

| Question                            | Part of the design                                 |
| ----------------------------------- | -------------------------------------------------- |
| What would I gain?                  | [One place to ask](#what-would-a-person-gain)      |
| Who could call it?                  | [The callers](#who-could-call-what)                |
| What would it never do?             | [The refusals](#what-would-stay-refused)           |
| What would be built first?          | [The first step](#what-is-the-smallest-first-step) |
| What does the owner need to settle? | [Open questions](#what-is-still-open)              |

**Nothing here is built.** The [running program](../reference/commands.md) has no
`mcp` command. The advice for now is to wait. The per-client setup below already
serves an agent that runs on the machine itself.

## What would a person gain?

A Machinefile can already choose guides and MCP servers through its plugins.
Spwn [places the guides](../../core/machine/plugin/internal/application/agentry.ts)
and [registers the servers](../../core/machine/plugin/internal/application/serving.ts)
in the settings of Claude Code, Codex and Gemini CLI **on that machine**.

An agent on your Mac that works on `dev` sees none of it. With one server per
machine, you could ask it "What can `dev` do for video?" and get the guides
chosen for `dev`, without copying them to your Mac. Removing the server from the
agent's settings would remove that view.

## Who could call what?

You would start one server for one named machine. The agent could not name another.

| Caller                    | At first                                                                       |
| ------------------------- | ------------------------------------------------------------------------------ |
| An agent on this Mac      | Read the catalogue and guides of that machine                                  |
| An agent inside a machine | Nothing. It has the per-client setup                                           |
| An agent on a paired Mac  | Nothing. The [device link](trust.md#what-does-a-pairing-establish) is not open |
| Anyone on the network     | Nothing. The server would listen on no port                                    |

The catalogue would list the guides and MCP servers that the machine's plugins
declare. It would start none of those servers. Guides would be read-only and
come from the revision the plugin names.

## What would stay refused?

- Every change, including an apply, an install, a share, a start and a deletion.
- A terminal, a command, a file path chosen by the agent and any other machine.
- Secrets, sign-ins, logs, the Journal and Spwn's memory.
- Consent. The server would accept no `--yes`, typed name or plan digest.
  A person would still [approve a change](../guides/approve-a-change.md) in Spwn.

A guide is text for a model. It would grant no permission, and Spwn would write
the server's own tool descriptions.

**This would not contain an agent.** A program running as you can already run
`spwn` or reach its [local socket](../../app/engine/README.md#what-can-run-at-the-same-time).
The refusals limit what this server offers, not what that program can do.

## What is the smallest first step?

1. Check the setup that ships. In a disposable machine, install one guide and
   one MCP server, then ask each client to find both. If a client misses one,
   fix that setup first. No server is needed for this step.
2. If the need remains, add `spwn mcp --on dev`. Your agent would start it and
   talk to it over standard input and output. It would offer one tool,
   `catalogue`, and the guides as resources.
3. Prove it with two machines. The server for one must never answer for the
   other. It must offer no second tool and change neither machine.

## What is still open?

| Question for the owner                                  | Recommendation                             |
| ------------------------------------------------------- | ------------------------------------------ |
| Build it now?                                           | No. Do step 1 and decide on its result     |
| Is an agent on this Mac the right first caller?         | Yes. It needs no network service           |
| Should This Mac have a server too?                      | Not at first. Start with local guests      |
| Should it also read the machine's state and checks?     | Not at first. `spwn` already answers those |
| Could an agent later prepare a plan for you to approve? | Decide separately, with a security review  |
| Who adds the server to an agent's settings?             | You do, once per machine                   |
