# The Mind

This draft explores how an agent could keep what it learns while retaining its identity.

| Question                           | Part of the design                           |
| ---------------------------------- | -------------------------------------------- |
| What stays the same across tasks?  | [Soul and Mind](#what-stays-the-same)        |
| How does experience become useful? | [Dream and Sleep](#how-would-an-agent-learn) |
| Can an experiment be undone?       | [Versions](#what-would-a-fork-share)         |

[Agents are a draft](../../product.yaml). The [agent outline](../../__drafts__/outline/core/agent/agent/README.md)
gives the context. The operations below are design choices to evaluate.
There are no corresponding commands in [the running program](../reference/commands.md).

## What stays the same?

The Soul holds an agent's purpose, values, bonds, role and voice. Changing it is deliberate.
The Mind holds skills and memory. It can change after each task. Neither grants permission
to use a machine.

| Part of the Mind | What it records                                        | Example                               |
| ---------------- | ------------------------------------------------------ | ------------------------------------- |
| Skill            | A capability, its trigger, context, steps and rollback | How to deploy a service               |
| Knowledge        | A fact or convention                                   | Where the service runs                |
| Playbook         | What to do in a particular situation                   | How to respond to a failed deployment |
| Journal          | What happened during one session                       | Which step failed and what fixed it   |

The design uses Markdown files. A person can author a skill or a playbook.
An agent can also infer a playbook from experience and mark it `auto-discovered: true`.

## How would an agent learn?

**Dream** is a review after a task. The agent records what happened, looks for a pattern
and proposes a playbook or a fact for later use.

**Sleep** reviews accumulated experience. The design separates two kinds of work.

- An age-based pass would archive playbooks untouched for 30 days, remove journal
  entries untouched for 90 days and record the counts.
- A review of meaning would reconcile conflicting facts, combine related playbooks
  and retire advice that has lost its value.

It remains open which work belongs inside the agent's runtime and which a process
over the files could perform. An implicit layer of learned behavior is also deferred.

## What would a fork share?

A snapshot captures one agent's Mind. A fork starts with its own copy and shares the
same Soul. A rollback restores that agent's snapshot without changing its peers.

Merging raises a separate question for each kind of memory. Journals can be appended.
Two playbooks can remain alternatives. Conflicting knowledge needs a choice between
recency and a review by the agent. The default conflict policy remains open.
