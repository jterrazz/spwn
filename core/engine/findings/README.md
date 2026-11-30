# findings

What needs the owner: ranked, counted per scope, and cleared only from this Mac.

The engine hands it every check the program was given and the names of the machines that are there. It reads each check on each machine, ranks what was found into one list, and counts it per machine; the tree shows that count beside each machine and in the inbox.

```sh
.artifacts/go/spwn needs list
.artifacts/go/spwn needs list --json
```

## Read it in five minutes

1. `contract/findings.go`: one call, `needs.list`, one document: the needs, ranked, and a count per machine.
2. `internal/domain/rank.go`: the rules: what was found ranks first, every machine is counted, a check that cannot be read is a need.
3. `internal/application/findings.go`: every check, on every machine, in the order given.
4. `composition.go`: what the engine hands it, the call, and the count the tree reads.

## Owns

- The one list of what needs the owner, from every check of every part, on every machine that is there.
- Its rank, and its count per machine.
- What a check that cannot be read becomes: a need of its machine, which never hides what the other checks found.

## Never

- A check: each is given by the part of the program that knows what can be wrong, and none is named here.
- A repair done for the person: a need says its repair, and the person or an agent runs it.
- A clear asked from afar: a device never clears a finding about itself, and `needs.clear` is a local call.

## What is a seed here

- `needs.show`, `needs.fix` and `needs.clear` are owed, and so is `--all`: nothing is cleared yet, so every need is listed.
- The count is per machine only: the counts per space and for the whole come with the needs of the Agent and OS spaces.
- The rank is two steps, found then unread: no need says how urgent it is yet.
- Every reading reads every check again: nothing is kept between two readings, so the tree waits on the checks of each machine.

A permission is no check of a machine: `core/engine/permissions` answers for the Mac the program runs on, and its one required permission is read by no process before it asks, so it raises no need yet.
