# ADR-121: What another Mac reports acts on nothing here

**Status:** Proposed
**Date:** 2026-11-29

Proposed by an agent, on the security lot `fix/a-far-needs-line-runs-nothing-here`; the owner has not ruled.

## Context

A Mac shows the Overview of the owner's other Macs, and each need of an Overview may carry a fix. On 2026-11-29 a read of the code found that a fix another Mac wrote acted on the Mac that drew it:

- **A line in Terminal.** The window built its "Run in Terminal" button for any need that said `InTerminal`, so another Mac chose a line that waited for one Return in this Mac's Terminal.
- **A line in the clipboard.** The menu bar's Copy fix copied a reported need's `Command`, and the command line printed it bare in the fix column.
- **A call aimed here.** A reported need's call ran at the machine its `On` named, a name the other Mac wrote: its page could draw a Delete of one of this Mac's VMs.

Only the pane was refused, in the window alone, by a test on a name the need itself carried.

Two ways were weighed:

- **A. Each surface refuses.** Three surfaces today, each free to forget, and the next one starts unprotected.
- **B. The engine holds a report as a report where it comes in**, and the surfaces that can tell refuse too. One rule, and a second lock that does not lean on it.

## Decision

B.

1. **A report is words.** A need another Mac reported keeps what it says: its machine, section, subject, text, detail, severity, mark, verb and noun, its `Path`, and the line it said as `Theirs`. It carries nothing that acts on this Mac: its `Command`, `InTerminal`, `Pane` and `Object` are emptied where it comes in.
2. **The list is what is kept, never what is removed.** A field added to a need that a surface acts on is emptied for a report until this decision is amended to keep it.
3. **`Theirs` is never acted on.** No surface runs it, opens it or copies it by a gesture. It is shown as that Mac's line (`on that machine: <line>`, `fix it on <mac>: <line>`), and the window, which draws no command as a sentence, draws "Fix it on" that Mac instead.
4. **A reported call runs at its reporter's machines.** A need's call is kept only when it runs at the computer that reported it or at a machine this Mac's records do not name; one aimed at this Mac, at one of its VMs or at no machine carries no call. The window offers a reported call only when its machine is found in that Mac's own list.
5. **Far is the engine's knowledge.** A report is one that came over the link the engine holds to another Mac (`engine/readers`), or that the Router resolved to another computer or a VM of one (`remote.Router`, rows `other-computer` and `far-vm`). No field of the report decides it: a need that names this Mac, one of its VMs or no machine is a report all the same.
6. **Two locks.** The rule is the engine's, at those two places (`overview.Summary.Reported`, `overview.read`'s `Afar`). The belt is each surface's own knowledge of which Mac it drew: the menu bar's feeds by All machines, the window by the machine it asked.
7. **This Mac's own keeps its gesture.** A need of This Mac, or of a VM of This Mac, is no report: its answer is whole.

## Consequences

- A need of another Mac that was fixed by a button here is now fixed on that Mac, or by a call that runs there.
- A call that answers from another computer and carries something a surface acts on declares what it keeps (`Afar`); one that declares nothing is kept whole, so a new such call is a review's to catch.
- `Theirs` is optional on the wire, so the state revision does not move ([ADR-101](101-a-change-an-older-peer-cannot-ignore-raises-the-state-revision.md)).
- Not decided here: the address of a shared port another Mac lists still opens in this Mac's browser, as an `http` or `https` address alone, and the menu bar's ssh line for another Mac's VM is built from that VM's reported address.
- On the link's copy, which machines a reported need may name is the admission's own rule, landed apart from this decision.
