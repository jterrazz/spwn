# ADR-121: What another Mac reports acts on nothing here

**Status:** Proposed
**Date:** 2026-11-29

Proposed by an agent, on the security lot `fix/a-far-needs-line-runs-nothing-here` and the rulings of its security read; the owner has not ruled.

## Context

A Mac shows the Overview of the owner's other Macs, and each need of an Overview may carry a fix. On 2026-11-29 a read of the code found that a fix another Mac wrote acted on the Mac that drew it:

- **A line in Terminal.** The window built its "Run in Terminal" button for any need that said `InTerminal`, so another Mac chose a line that waited for one Return in this Mac's Terminal.
- **A line in the clipboard.** The menu bar's Copy fix copied a reported need's `Command`, and the command line printed it bare in the fix column.
- **A call aimed here.** A reported need's call ran at the machine its `On` named, a name the other Mac wrote: its page could draw a Delete of one of this Mac's VMs.

Only the pane was refused, in the window alone, by a test on a name the need itself carried.

Two ways were weighed:

- **A. Each surface refuses.** Three surfaces today, each free to forget, and the next one starts unprotected.
- **B. The engine holds a report as a report where it comes in**, and the surfaces that can tell refuse too. One rule, and a second lock that does not lean on it.

A first form of B emptied four fields of a reported need and kept the rest. Its security read refused it: a list of what is removed lets through the field added tomorrow, a page of the menu bar still read which Mac a need was of from the name that Mac wrote, and a name the records could not place was taken as the reporter's own.

## Decision

B, as an allow-list.

1. **A reported Overview is built, never trimmed.** The whole of it is made again, each type it holds by a builder that names its fields: the Overview, its head, its needs, its lines and their parts, its VMs, its readiness checks and its verdicts. A need keeps its section, subject, text and detail, its severity and marks (`Broken`, `Severity`, `Upkeep`, `Mark`, `Verb`, `Noun`), its `Path`, the line it said as `Theirs`, and `By`, the computer that reported it as the engine names it. Every other field is absent by construction: a need's `Command`, `InTerminal`, `Pane` and `Object` and the head's `ThisMac` today, and any field one of those types gains until this decision is amended to name it. A test fills every field of every one of those types and fails on a field no builder names.
2. **`Theirs` is never acted on, and a report prints no line to paste.** No surface runs `Theirs`, opens it or copies it by a gesture. On the command line the fix column is lines to paste: it says `fix it on <mac>` for a reported need that carries a call, a line or a file, whatever they hold; no hint under the page is made of a reported need's call; and a reported server's SSH line is its words, never an `ssh` line, the machine it reaches being that Mac's choice.
3. **A report speaks for its reporter's machines alone.** They are the computer that reported it, and a VM this Mac's records hold as that computer's and as nothing of this Mac's own. A need keeps the machine it names, and its call with its input and typed answer, only for one of those. It fails closed: a name no record holds, another computer's VM, and every name while the records do not read are not the reporter's.
4. **Far is the engine's knowledge.** A report is one that came over the link the engine holds to another Mac (`engine/readers`), or that the Router resolved to another computer or a VM of one (`remote.Router`, rows `other-computer` and `far-vm`). No field of the report decides it, and no surface reads which machine an Overview is of from a name that Mac wrote: the builder takes the name from the engine that took the report, and a reported head is never This Mac's. The stored copy is held under the name of the key it was admitted at, an answer under the machine the Router addressed, and a page of the menu bar names it as All machines does.
5. **Two locks.** The rule is the engine's, at those two places (`overview.Summary.Reported`). The belt is each surface's own knowledge of which Mac it drew: the menu bar's feeds report again every Overview All machines gives another Mac, and the window refuses on the machine it asked.
6. **An address another Mac wrote opens nothing in a click.** The link of a public port, of a share or of a server's site that another Mac reports is drawn and copied, never opened, by the menu bar or the window. It reaches every surface only as the address the engine built again from its parts (`ports.BuiltHere`): `http`, `https` or no scheme, a name of ASCII letters, digits, dots and hyphens, a port that is a number, and under a scheme a path of plain letters. An address that is anything else (a user, a query, a space, a control, newline or bidi character, a letter outside ASCII, a path past 256 letters) is dropped, and its row offers no Copy. So is one that names the machine reading it: `localhost` and any name under it, a loopback address, `0.0.0.0`, and a number a browser reads as one of those (`127.1`, `2130706433`, `0x7f.0.0.1`), since a paste of it reaches This Mac's own services; a share of another Mac therefore shows no local address here. The engine builds it where another Mac's ports come in, at three places: the copy its link holds (`engine/readers`), what `ports.list` gathers from the other Macs, and any `ports.list` another computer answered through the Router (its `Afar`); ports taken in so are never This Mac's, whatever they say (item 8). So the window, the command line and the menu bar all receive an address built here, and the menu bar's pages build it again before they copy, a belt that costs one call, since a page draws whatever reading it is handed. A server of another Mac has no ssh line to copy: this Mac holds no address of it but the one that Mac reports. An address this Mac builds itself, from its own record of that Mac and a port's number, may open; none is built today.
7. **This Mac's own keeps its gesture.** A need of This Mac, or of a VM of This Mac, is no report: its answer is whole, and the fix column prints its call with each word of its input as one word to a shell.
8. **The ports another Mac reports are built here, field by field.** Like its Overview (item 1), they are a new value made from named fields (`ports.MacPorts.Reported`, `ports.Listing.Reported`), at the same three places as item 6, so a field any of their types gains later is absent until a builder names it; a story fails on a field nobody decided. A number is held in its range (a port from 1 to 65535, a count never negative), a state as one of its words (an unknown reach is held as outside, an unknown answer as unreachable, any other unknown word as none), a name (a VM, a public name, a route, a profile) in the letters of a name, an address by item 6, a bind in the letters of an address, and every other word (a process, a label, a detail, a rights line, a verdict's sentences) without its control and bidi characters. A row whose machine is no name, or whose port is no port, is dropped. **The Mac is the reporter**: the ports are held under the name this Mac's records give the Mac that was asked, a port of them is that Mac's own or one of a VM on that Mac, whatever Mac the report names, and a declaration is of the port that carries it. A listing another computer answered keeps the one Mac it calls its own, as the machine that was asked, and drops what it says of any other. Never carried: `ThisMac`, the Machinefile a VM's rights name (a file to open), and of the tailnet node its client path, peers and serves. The menu bar holds the same rule again where it draws: Share of a listed port runs at the Mac whose ports those are, never at the Mac a port names, and Declare public offers no line for a reported port whose machine is not a name, its words quoted as a shell reads them for every port.

## Consequences

- A need of another Mac that was fixed by a button here is now fixed on that Mac, or by a call that runs there.
- A port of another Mac's server that opened in a click is now copied, in the menu bar and the window; the Open returns when this Mac builds the address itself (item 6).
- A call that answers from another computer and carries something a surface acts on declares what it keeps (`Afar`); one that declares nothing is kept whole, so a new such call is a review's to catch.
- `Theirs`, a need's `By` and an Overview's `By` are optional on the wire, so the state revision does not move ([ADR-101](101-a-change-an-older-peer-cannot-ignore-raises-the-state-revision.md)).
- A VM of another Mac that this Mac's records do not hold yet shows its needs without their calls until the records name it.
- A server read `--on` another Mac shows the word of its SSH line and no `ssh` line to paste.
- An address of another Mac that is not plain (a query, an internationalised name not written in ASCII) has no Copy on any surface.
- The words of a report (a need's subject, text, detail, noun, file and line; a verdict's sentences; a line's reason and its parts' words; a VM's name and failing step; a readiness check's words) lose every control character, a newline and an escape among them, and every bidi control, where the report is built. A sentence that held a line break is drawn as one line.
- A share of another Mac shows no local address, and `ports --all --on <mac>` lists that Mac's ports alone: what it says of a third Mac is asked of that Mac instead.
- A VM of another Mac whose name is outside the letters of a name has no port listed here.
- The states, kinds and keys of a reported Overview lose the same characters as its words; they are not checked against their closed lists yet.
- Not decided here: a kept call's input, which is sent back to the Mac that wrote it as written; the other things another Mac answers through the Router (its machines, accounts, activity, apps, disk and journal), each kept whole until its call declares an `Afar`; and the tailnet's repair hint on a list of another Mac's ports, a line of this build's own words that would run here.
