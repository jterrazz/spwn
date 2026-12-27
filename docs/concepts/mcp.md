# One MCP server per machine

This is a proposal: let an agent on your Mac ask one machine which guides and tools it offers.
**Nothing here is built.** The [program](../reference/commands.md) has no `mcp` command, and the advice for
now is to wait.

MCP is the protocol agents such as Claude Code use to reach outside tools.

## The gap it would fill

You ask the agent on your Mac to cut a video on the machine `dev`. The file of `dev` chose three guides
about video. The agent sees none of them, because they live on `dev`.

An agent that runs on `dev` itself is already served. Spwn
[places the guides](../../packages/core/machine/plugin/internal/application/agentry.ts) and
[registers the MCP servers](../../packages/core/machine/plugin/internal/application/serving.ts) in the settings of
Claude Code, Codex and Gemini CLI on that machine.

With one server per machine, you could ask from your Mac "What can `dev` do for video?" and get those
guides, without copying them. Take the server out of the agent's settings, and the view is gone.

## Who could call it

You would start one server for one named machine. The agent could not name another.

| Caller                    | At first                                                                       |
| ------------------------- | ------------------------------------------------------------------------------ |
| An agent on this Mac      | Reads the catalogue and guides of that machine                                 |
| An agent inside a machine | Nothing. It has the setup above                                                |
| An agent on a paired Mac  | Nothing. The [device link](trust.md#what-does-a-pairing-establish) is not open |
| Anyone on the network     | Nothing. The server would listen on no port                                    |

The catalogue would list the guides and MCP servers that the machine's plugins declare, and start none of
them. Guides would be read-only, at the revision the plugin names.

## What it would always refuse

- Every change: an apply, an install, a share, a start, a deletion.
- A terminal, a command, a file path chosen by the agent, and any other machine.
- Secrets, sign-ins, logs, the journal and Spwn's memory.
- Consent. It would accept no `--yes`, typed name or digest. A person would still
  [approve a change](../guides/approve-a-change.md) in Spwn.

A guide is text for a model. It would grant no permission, and Spwn would write the server's own tool
descriptions.

**This would not contain an agent.** A program running as you can already run `spwn` or reach its
[local socket](../../apps/engine/README.md#what-can-run-at-the-same-time). The refusals limit what the server
offers, not what that program can do.

## The smallest first step

1. **Check what ships.** In a throwaway machine, install one guide and one MCP server, then ask each client to
   find both. If a client misses one, fix that first. No server is needed.
2. **If the need is still there, add a command `mcp` that serves one machine.** The agent would start it and talk to it over
   standard input and output. It would offer one tool, `catalogue`, and the guides as resources.
3. **Prove it with two machines.** The server of one never answers for the other, offers no second tool and
   changes neither.

## What the maintainer has to settle

| Question                                                | Recommendation                             |
| ------------------------------------------------------- | ------------------------------------------ |
| Build it now?                                           | No. Do step 1 and decide on its result     |
| Is an agent on this Mac the right first caller?         | Yes. It needs no network service           |
| Should This Mac have a server too?                      | Not at first. Start with local guests      |
| Should it also read the machine's state and checks?     | Not at first. `spwn` already answers those |
| Could an agent later prepare a plan for you to approve? | Decide separately, with a security review  |
| Who adds the server to an agent's settings?             | You do, once per machine                   |

## Next

- [What Spwn trusts](trust.md) explains why refusing a call does not contain a program.
- [Plugin manifest](../reference/plugin-manifest.md) shows how a plugin declares a guide or an MCP server today.
