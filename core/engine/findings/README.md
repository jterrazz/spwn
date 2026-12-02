# findings

What needs the owner: ranked, counted per scope, and cleared only from this Mac.

The engine hands it every check the program was given, the names of the machines that are there, and the program's own list of calls. It reads each check on each machine and the permissions of this Mac, takes what the other Macs report, ranks it all into one list, and counts it per machine; the tree shows that count beside each machine and in the inbox, and the overview of a machine shows its needs.

```sh
.artifacts/go/spwn needs list
.artifacts/go/spwn needs show 3f2a9c1e
.artifacts/go/spwn needs fix 3f2a9c1e
.artifacts/go/spwn needs clear 3f2a9c1e
.artifacts/go/spwn needs list --all
```

## Read it in five minutes

1. `contract/findings.go`: four calls, `needs.list`, `needs.show`, `needs.fix` and `needs.clear`, the two first read from afar, and one need: its id, the Mac that read it, its machine, its check, its tone, its words, and the call that fixes it, which only a need this Mac read can carry.
2. `internal/domain/rank.go`: the rules: what stops the work ranks first, then what was found, then what could not be read, this Mac's before another Mac's; a need another Mac reported is that Mac's, in one line of plain words, and carries no call; what a device tried, in this Mac's own words; the closed list of the calls a need may run.
3. `internal/application/findings.go`: every check on every machine, the permissions of this Mac, what each other Mac reports, and a fix refused before anything runs unless this Mac read the need and its call is on the list.
4. `internal/application/tried.go`: what each device tried, kept in the memory by its key, and said by the book's name of that key.
5. `internal/infrastructure/peers/`: this Mac, asked through the permissions brick's contract, and its book, through the device brick's.
6. `composition.go`: what the engine hands it, the calls, the count the tree reads, the needs the overview reads, and what the link tells it a device tried.

## Owns

- The one list of what needs the owner, from every check of every part, on every machine that is there, from the permissions of this Mac, and from what the other Macs report.
- Its rank, its ids, and its count per machine.
- What each device tried that is not its own: the count of the frames it sent naming a call this Mac answers to itself alone, kept in the memory under its key's fingerprint (store `findings.tried`), so a restart keeps it.
- What the owner cleared at this Mac: a cleared need leaves the list and the counts, and `needs list --all` shows it again, marked cleared. Each clear is kept in the memory, the store `findings.cleared`, one row per need under its id, so it outlives a restart; a memory that cannot be read clears nothing. A clear hides the need it was made of alone: one that shares its id but names another Mac, machine or check, or says other words, stays listed, and an id two needs share is refused by `needs show`, `needs fix` and `needs clear` as `findings.ambiguous`, since an id is eight letters of a sum another Mac can search its words to reach. A clear names the Mac, the machine and the check of its need, so a rename of a machine of this Mac moves it, by `Carried`, to the id the same need has under the new name: it stays cleared there, and a machine that takes the old name later finds nothing cleared. A clear that does not name all three is no clear: the memory refuses to write it and reads none.
- What a check that cannot be read becomes: a need of its machine, which never hides what the other checks found; and what a Mac that cannot be asked becomes: a need of that Mac, never a silence.
- The one call that fixes a need on this Mac, from a closed list: `permissions.ask`.

## How a need is raised, and never falsely

- A permission raises a need only from what it was read to be: the required one refused is `bad`, the required one never asked is `warn`. One given, one the work can do without, and one that could not be read raise none. Local Network, which no process can read, so reads `not-read`, never raises one (`core/engine/permissions`, "What is a seed here").
- A need another Mac reported is that Mac's whatever it claims: one it says is about "This Mac" is about the reporter itself, its words lose every control character and line break, and it never carries a call. `needs fix` refuses it with `findings.far`, and its plan refuses the same, so nothing it holds runs here.
- A machine is addressed by its Mac and its name, so a name several Macs report, this Mac's own included, is each reporter's, and only what this Mac read is counted on its machines. A need about a machine outside the reporter's scope (a name no machine can have, as "This Mac" in other letters or a name in capitals, or another Mac's name, any device this Mac's book lets in, dialed or not) is dropped, and the count of what was dropped is one need of the reporter; a book that cannot be read is a need of this Mac.
- A device that tried what is not its own (a frame naming a call this Mac answers to itself alone, which no build sends through the link) is one `bad` need of this Mac: "<device> tried N times to reach what this Mac answers to itself alone, and nothing it sent ran". The device is said by the name the book gives its key now, so a name the book gives another key later is never accused, and a key the book no longer holds is not said. The need names no call, command or path of what the device sent and carries no call. A frame that reaches nothing this Mac holds accuses nobody (`core/engine/link`, "Owns"). Its words change with the count, so a need cleared is listed again at the next frame.
- A Mac that asks over the link gets this Mac's own needs alone, never what another Mac reported here: nothing is relayed, and two Macs that list each other ask each other once. What a device tried is never answered over the link: it names who this Mac lets in, which the book answers at this Mac alone.

## Never

- A check: each is given by the part of the program that knows what can be wrong, and none is named here.
- A repair done for the person, except the one call of the closed list, on this Mac, at the owner's `needs fix`.
- A clear asked from afar: a device never clears a finding about itself, and `needs.clear` is a local call.

## What is a seed here

- No other Mac reports yet: the engine reads each Mac its link dialed, on its channel of needs, but nothing of the engine dials yet (`core/engine/link`, "What is a seed here").
- A check of a part says no tone and no call, so every need it finds is `warn` and fixed by hand.
- What a device tried is told by the link's door alone, and nothing of the engine opens that door yet; a count the memory cannot write is lost, and the frame is refused all the same.
- The count is per machine only: the counts per space and for the whole come with the needs of the Agent and OS spaces.
- Every reading reads every check again: nothing is kept between two readings, so the tree waits on the checks of each machine.
