# The Mind

An agent is three layers, identity, skills and memory, and the line between them is how each behaves over time.

The brick that holds an agent is `core/agent/agent`, a draft since beta 1.0 is the Machine domain alone ([its outline](../../__drafts__/outline/core/agent/agent/README.md)), and it holds an agent as the Library lays one: its file `agents/<name>.yaml`, and beside it the folder of its `SOUL.md` and its layers, made, edited, forked, exported, imported and deleted, with no run yet. This page is the design the brick grows into, so nothing below the folder is proved by code until a lot says so.

## The three layers

- **Identity**: the core of purpose, values, bonds, role and voice. It does not fork, does not sleep and is not pruned.
- **Skills**: what the agent can do, each with a trigger, the context it needs, steps and a rollback.
- **Memory**: what the agent knows and has lived: knowledge, playbooks and a journal. It grows with experience, is tidied by Sleep and branches when the agent is forked.

Identity is what keeps the accumulation coherent: an agent that evolves long enough without one drifts from its purpose. Security never lives in any of the three layers: what an agent may reach is what a machine was given, by [the permissions of the engine](../../core/engine/permissions/README.md).

| Layer     | What it defines                                         | The rule that is not obvious                                                  |
| --------- | ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Purpose   | Why the agent exists: mission plus the scope it owns    | A north star, not a task list                                                 |
| Values    | What the agent stands for                               | Traits it upholds, never behavioural constraints                              |
| Bonds     | Who the agent trusts: operators and peers, with a level | Bonds survive forks, so a clone is never cut from its chain of accountability |
| Role      | Who the agent is: role, style, operating preferences    | Identity, not chains: the agent may deviate on judgment                       |
| Skills    | What the agent can do                                   | Each carries a trigger, required context, steps and a rollback                |
| Knowledge | What the agent knows: facts, stack, conventions         | Mutable and queryable                                                         |
| Playbooks | How the agent acts: a "when" clause and numbered steps  | Written by hand, or discovered from patterns of the journal                   |
| Journal   | What the agent lived: one file per session              | Appended by the system, never edited                                          |

### Skills, playbooks and knowledge

The three look alike and are not.

|              | Skills                    | Playbooks                        | Knowledge                  |
| ------------ | ------------------------- | -------------------------------- | -------------------------- |
| Purpose      | Define a capability       | Record a procedure               | Store facts                |
| Triggered by | Operator request or event | A situation that matches         | Query or reference         |
| Mutability   | Versioned, hand-authored  | Hand-authored or auto-discovered | Continuously updated       |
| In one line  | "I can deploy"            | "When I deploy, I do X, Y, Z"    | "The deploy target is AWS" |

## Soul and Mind

The Soul is the identity layer. The Mind is everything that changes: skills, knowledge, playbooks and the journal. The split is behavioural.

|              | Soul                             | Mind                                    |
| ------------ | -------------------------------- | --------------------------------------- |
| Changes      | Never, or rarely and with intent | Constantly: grows, prunes, restructures |
| During Sleep | Untouched                        | Old playbooks archived, old journal cut |
| During Fork  | Shared across all forks          | Each fork gets its own copy             |
| During Merge | No conflict possible             | Needs conflict resolution               |

The files are plain markdown that the runtime of an agent reads as it reads its own: the Soul shapes identity the way an agent file does, and playbooks the way a skill does. There is no custom loader.

## Dream and Sleep

Dream is the incremental cycle, one task at a time: the agent works and appends to its journal, reviews the entries, distils patterns into candidate playbooks or knowledge, and promotes the confident ones with an `auto-discovered: true` tag. The next task starts from the promoted playbook. The framework gives the primitives, snapshot, fork and merge, and the reflection runs as a feature of the agent on top.

An agent that only accumulates degrades: the journal grows without bound, new lessons contradict old ones, outdated playbooks go unread. Sleep is the answer, a pass over the Mind with the Soul as its fixed point.

- **A mechanical pass** runs no model: a playbook not touched for 30 days moves to an archive, a journal entry not touched for 90 days is deleted, and a file of the pass records both counts. Age is its only rule, and it never reads what a file says.
- **A designed pass** consolidates the journal into knowledge, retires low-confidence playbooks, merges related ones, revises the agent's model of itself, and may dream across experiences. Its depth varies, from a nap after a few tasks to a deep sleep after a milestone.

Undecided: whether the designed pass runs inside the sandbox through the runtime (consistent, slow, costly), outside it as a process over the files (fast, deterministic, blind to meaning), or as a hybrid in which the program compresses and deduplicates and the agent resolves contradictions. The lean is the hybrid.

## Versioning a Mind

Memory is versioned as code is: snapshot, fork, merge, rollback. An agent can try a risky approach without corrupting what it knows, run two strategies in parallel, or hand an experienced Mind to a new agent.

| Operation | What it does                                               | Effect on the Soul           |
| --------- | ---------------------------------------------------------- | ---------------------------- |
| Snapshot  | Captures a Mind at a point in time; immutable afterwards   | Not included, always current |
| Fork      | Copies a Mind so it can diverge; the original is untouched | Shared, not copied           |
| Merge     | Applies one branch's changes into another                  | No conflict possible         |
| Rollback  | Restores a Mind to a snapshot, discarding what came after  | Untouched                    |

Two forks of one agent share one Soul, so however far they diverge in what they know they stay the same agent. Versioning is per agent: each branches on its own, which is what makes a failed approach cheap to take back without touching its peers.

| Conflict  | Resolution                                                                  |
| --------- | --------------------------------------------------------------------------- |
| Knowledge | Keep the most recent version, or have the agent reconcile the two           |
| Playbook  | Keep both as alternatives and let the agent choose on context               |
| Journal   | No conflict possible: journals are append-only, so a merge is concatenation |

Undecided: the default when two branches touched the same file. The lean is an agent-mediated merge for knowledge, both kept for playbooks and concatenation for the journal.

## Instincts

A fourth kind of memory, the implicit patterns that emerge from repeated experience, is deferred. Until it exists, a discovered pattern lives among the playbooks behind the `auto-discovered: true` tag, which keeps the layer's door open without a structure built for it.
