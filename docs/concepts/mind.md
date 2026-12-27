# The Mind

This is a draft: how an agent could learn from its work and still be the same agent.
[Agents](../../product.yaml) are not in the program yet, so no [command](../reference/commands.md) does
what this page says. The [agent outline](../../__drafts__/outline/core/agent/agent/README.md) gives the
wider design.

## An agent deploys a service twice

On Monday, an agent deploys a service and the deployment fails. It finds that the old process still held the
port, stops it, and tries again. On Friday it deploys once more. Today it would have to find that out again.

In this design, Monday leaves something behind: a line in its journal, then a playbook that says "check the
port first". What it learned changes. Who it is does not.

## The Soul stays, the Mind changes

The **Soul** holds an agent's purpose, values, bonds, role and voice. You change it on purpose, or not at
all. Bonds name the people and agents it trusts, and how much.

The **Mind** holds skills and memory. It can change after each task.

| Part of the Mind | What it records                                        | Example                               |
| ---------------- | ------------------------------------------------------ | ------------------------------------- |
| Skill            | A capability, its trigger, context, steps and rollback | How to deploy a service               |
| Knowledge        | A fact or convention                                   | Where the service runs                |
| Playbook         | What to do in a particular situation                   | How to respond to a failed deployment |
| Journal          | What happened during one session                       | Which step failed and what fixed it   |

- A person writes and versions a skill. A request or an event triggers it.
- Knowledge can be edited and searched.
- A playbook is a condition and ordered steps. A person writes it, or the agent infers it and marks
  it `auto-discovered: true`.
- Only the system adds to a journal, one file per session, and nobody edits past entries.

Everything would be ordinary Markdown, read with no special loader: `agents/<name>.yaml`, and beside it a
folder with `SOUL.md` and the layers.

**Neither one grants access.** Values guide judgment and enforce nothing. What an agent may touch would still
depend on the machine and its [permissions](../../packages/core/engine/permissions/README.md).

## Dream: look back after a task

The agent records what happened, looks for a pattern, and proposes a playbook or a fact. Only a result it
trusts guides the next task. A bad lesson could be undone, because each review would make a new version.

## Sleep: tidy up from time to time

A memory that only grows stops helping. Two kinds of work would keep it useful, and neither touches the Soul:

- **By age.** Archive playbooks untouched for 30 days, remove journal entries untouched for 90, and write
  down both counts. It reads no content and runs no model, so a useful entry can age out too.
- **By meaning.** Settle facts that disagree, join playbooks that say the same, and retire advice that no
  longer helps.

Who does which is open. Inside the agent's sandbox, the work could be slow and costly. A program over the
files is fast, but can miss the meaning. The leading idea is to share it: the program compresses and
removes duplicates, then the agent settles contradictions. A separate layer for unspoken patterns is put
off. Until then they stay in playbooks.

## Fork: try something without risk

- **A snapshot** freezes one agent's Mind. The Soul is not in it.
- **A fork** starts from a copy of the Mind and leaves the original alone. Both share the same current Soul,
  bonds included.
- **A merge** brings one branch into another, and never merges identity.
- **A rollback** drops that agent's changes since the snapshot. Its Soul and other agents are untouched.

Merging is the hard part. Two journals can be joined end to end. Two playbooks can stay as alternatives. Two
facts that disagree need a choice, between the newer one and a review by the agent. Which one is the default
is still open.

## Next

- [Architecture](architecture.md#what-belongs-in-the-core) shows where agents would sit beside machines.
- [The words of Spwn](words.md) covers what exists today.
