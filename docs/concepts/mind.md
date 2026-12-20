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
The proposed layout pairs `agents/<name>.yaml` with a folder for
`SOUL.md` and the layers. The runtime would read ordinary Markdown
without a separate loader.

## What stays the same?

The Soul holds an agent's purpose, values, bonds, role and voice. Changing it is deliberate.
The Mind holds skills and memory. It can change after each task. Neither grants permission
to use a machine. Access would still depend on the machine and its
[permissions](../../core/engine/permissions/README.md).

Purpose sets scope. Values and role guide judgment without enforcing
behavior. Bonds record trusted operators and peers and their levels of
trust. A fork would keep these ties. Sleep would leave the Soul alone.

| Part of the Mind | What it records                                        | Example                               |
| ---------------- | ------------------------------------------------------ | ------------------------------------- |
| Skill            | A capability, its trigger, context, steps and rollback | How to deploy a service               |
| Knowledge        | A fact or convention                                   | Where the service runs                |
| Playbook         | What to do in a particular situation                   | How to respond to a failed deployment |
| Journal          | What happened during one session                       | Which step failed and what fixed it   |

A person would write and version a skill. A request or event could
trigger it. Knowledge would remain editable and searchable. Playbooks
could start as written procedures with a condition and ordered steps.
Only the system would append to a session's journal, one file per
session, with no edits to past entries.
An agent can also infer a playbook from experience and mark it `auto-discovered: true`.

## How would an agent learn?

**Dream** is a review after a task. The agent records what happened, looks for a pattern
and proposes a playbook or a fact for later use. Only a result the agent
trusts would become guidance for the next task. The agent would do that
review using the versioning operations below.

**Sleep** reviews accumulated experience. The design separates two kinds of work.

- An age-based pass would archive playbooks untouched for 30 days, remove journal
  entries untouched for 90 days and record both counts in a file. It
  would use only age, without reading the contents or running a model.
  Even useful entries could age out.
- A review of meaning would reconcile conflicting facts, combine related playbooks
  and retire advice that has lost its value.

It remains open which work belongs inside the agent's runtime and which a process
over the files could perform. Running inside the sandbox could be slow
and expensive. A separate process could work quickly but miss meaning.
The leading proposal has the program compress and deduplicate, then
the agent resolve contradictions. A separate layer of implicit patterns
is deferred. Discovered patterns would remain in playbooks.

## What would a fork share?

A snapshot would freeze one agent's Mind and exclude the Soul. A fork
would leave the original intact, start from its own copy and share the
same current Soul. Merging one branch into another would never merge
identity. A rollback would discard that agent's changes since the
snapshot, leaving its Soul and peers untouched.

Merging raises a separate question for each kind of memory. Journals can be appended.
Two playbooks can remain alternatives. Conflicting knowledge needs a choice between
recency and a review by the agent. The default conflict policy remains open.
