# ADR-070: The engine keeps one read model; pages and views are its projections

**Status:** Accepted
**Date:** 2026-11-21
**Amended:** 2026-11-21, the line "A slice holds facts, never a value of the clock", accepted under the owner's standing go of 2026-11-21

Accepted by the owner on 2026-11-21.

## Context

A page of the menu bar was read only while a client watched it: each subscriber ran its own feed, whose first frame was an empty skeleton and whose reads ran one after another, so a machine's page filled after the sum of six to eight reads, up to a far Mac's 5 s budget twice. The window asked every read again every 30 s, on every focus and after every gesture, each a fleet read over ssh, and drew "Reading" over the page in between. The two apps shared nothing but the socket, and judged the engine's version by two rules: the menu bar called an engine older than its pages "stopped", the window called it "running". The lanes pool kept some readings for the engine's whole life, until a `Fresh` read forgot them all.

The owner decided on 2026-11-21: the engine keeps the machine pages' data warm permanently; both apps share one read model and one compatibility verdict; a far Mac pushes its slice when its record says so, else it is polled about every 30 s; with no client attached the fleet is read every 60 s; the window shows after its first paint, capped at 0.8 s, and its no-engine panel only after about 10 s.

## Decision

- **One store.** The engine holds one snapshot per revision of slices by key (`mac:<m>`, `ports:<m>`, `overview:<m>`, `awake:<m>`, `activity:<m>`, `signins:<m>`, and This Mac's own `tailnet`, `records`, `vault`), each with its value, its hash, when it was read and whether it is fresh, stale or unread (`apps/engine/engine/store`).
- **A slice holds facts, never a value of the clock.** A value read at an instant keeps the instant as the slice's read time, and one that moves with the clock keeps the fact it is made of: an Overview keeps its machine's boot instant, never its uptime. What moves with the clock (an uptime, an age, an "ago") is computed when a page or a view is projected, so the answers the clients see keep their shape and an unchanged world keeps its hashes.
- **What is not kept warm.** A machine's apps, settings and disk, and the two matrices, are not slices: kept permanently they would read brew, apt and the settings on every machine forever, a cost the owner's decision, which names the machine pages, does not cover. The window keeps reading them by their calls until benchmarks measure them and a later decision keeps them.
- **Readers, not watches, read.** Each slice has one reader with a cadence (attached and idle), a budget, and the gestures that make it due early (`apps/engine/engine/readers`). This Mac and its fleet are read every 30 s while a client is attached and every 60 s when none is; the overview every 15 min and after a changing call; sign-ins every 5 min attached, 15 min idle. A read that fails or runs late keeps its value, marked stale.
- **Pages and views are projections.** A page of the menu bar and a view of the window are pure functions of a snapshot, computed once per revision for every subscriber; a watch's first frame is the current projection, never a skeleton, and no read runs on an opening. A page of moving numbers (the live keys, the Activity page) stays on its 2 s sampler. `engine/feeds` imports no call (the architecture rule `FeedsReadNoCall`).
- **One stream, `engine.state`.** A Registry watch served by the engine: `opened`, then a `snapshot` (or, given `since` within the last 256 revisions of the same engine, `changed`), then `changed` with the whole value of each key whose hash moved, coalesced over 250 ms, and a `tick` every 15 s, which is the stream's liveness. A key is the unit of change; values are never patched.
- **Far Macs read their own store.** This Mac copies another Mac's slices from that Mac's `engine.state` over the link the Router already holds. Push or poll is a choice of each Mac's record in `preferences.json` (`macs.<name>.pushes`), and poll is the default: a held watch for a Mac whose record says `pushes`, else one ask every 30 s attached and 60 s idle. No far Mac is dialled on an opening. A far engine without `engine.state` is `far-too-old`, never read by the older calls. The Mac's record is remembered from what it sent. What this copy may write is bounded by the [amendment proposed on 2026-11-29](#amendment-proposed-on-2026-11-29).
- **One verdict.** `opened` carries the engine's page and state revisions and `fit` (`fits`, `engine-older`, `app-older`), computed by one function, in the same words for both apps. A client declares the range of revisions it draws: the newest it knows and the oldest it accepts. The verdict is `app-older` only when the engine's revision is above the newest the app knows, `engine-older` only when it is below the oldest the app accepts, and `fits` anywhere in between. A stream that does not fit sends nothing after `opened`; a client draws nothing before a `fits`, and an `opened` without `fit` is an engine older than the verdict.

This amends [ADR-016](016-api-v2-and-remote-by-api.md) (a far Mac's data now also arrives as a held watch on its link) and generalises the engine's rule that a reading slow or fanned out to every Mac is kept by a job, never read inside a watch. It reverses the rule that a page is read only while a client watches it.

## Consequences

- Opening a machine's page or the window's frame costs no read; two subscribers cost one read per slice.
- The engine reads all the time: every Mac reads itself every 60 s with no app open, every 30 s with one, and each Mac is asked by every other at that pace (or pushes). That is the cost the owner accepted for warm pages.
- A silent Mac keeps its last values, drawn stale, instead of losing its rows or turning its VMs to unknown.
- The menu bar's and the window's verdicts can no longer disagree; the menu bar no longer says "stopped" for an engine that runs. A newer app keeps drawing an older engine down to the oldest revision it accepts, so an app update does not wait on every engine of the fleet.
- A slice is encoded as an answer is, so a secret is withheld before the store holds it.
- The window's 30 s re-ask, focus re-ask and hello polling end with its adoption of the stream; the window keeps calls for gestures and for what the store does not keep (apps, settings, disk, the matrices, the engine's job state).
- The CLI's `station machines` keeps its own read of every Mac; whether it reads the engine's view instead is not decided here.
- A Mac whose station predates `engine.state` is read as `far-too-old` until it is updated.

## Amendment proposed on 2026-11-29

**Status:** Proposed

It qualifies "Far Macs read their own store": what the copy of another Mac may write comes from which Mac its link reaches, never from which Mac spoke first.

- **Its own name.** A key of a family a Mac exports (`mac:`, `ports:`, `overview:`, `awake:`, `activity:`, `signins:`) whose machine is a Mac's name is admitted from the link to that Mac alone. A name that is neither the link's own nor a VM it lists is refused, so nothing is claimed for a Mac the records do not name yet.
- **The VMs it lists.** An `overview:`, `activity:` or `signins:` key whose machine is a VM is admitted from a link only when that Mac's own `mac:` slice lists the VM, and the name is not This Mac's, not a VM This Mac has, not another Mac of the records.
- **This Mac's VMs, stopped included.** What This Mac has is what its engine holds from its start and what its own `mac:` slice lists; no other Mac is dialed before This Mac's first reading of itself, and a copy under a name This Mac comes to have is removed.
- **A name is not a Mac's to give twice.** A Mac's own `mac:` slice is held without the VMs it lists under This Mac's name, the name of a VM This Mac has or another Mac's of the records. The part comes back when the name is that Mac's again.
- **A name two Macs say is neither's.** A VM name two other Macs both say they have is held in neither's list while both say it, whoever was heard first: no slice under its key is written from either, and one already written is removed at the next sweep. It comes back to the one that still says it when the other says it no more.

Any other key a stream names is refused and said once in the engine's log, 64 keys of one Mac at most; what is no key is said once as such, never by its bytes; past 64 the log says the count each time it doubles. The owner accepted on 2026-11-29 ("tout ok oui") that a refused key becomes a "needs you" line.

- **One line per Mac.** A refused key that is another's is counted, written, failed or named gone, and This Mac's Overview raises one Needs-you line for that Mac: its name, that it tried to write or speak for things that are not its own, how many so far, and what to do. It never carries a key or a value.
- **The count outlives the memory.** The engine remembers 64 refused keys of a Mac, each counted once; past them every refusal counts, and the line says "times".
- **The refused Mac ends nothing.** No frame of that Mac lowers the count or ends the line, a snapshot that names nothing refused included. The count grows for as long as the Mac is in the records and the engine runs, and the last refusal's instant is kept.
- **It ends on the owner's time.** The product has no gesture that dismisses a need, so the line is raised until a day has passed since the last refusal, the Mac is forgotten, or the engine restarts. The count is held in memory only: a restart starts it again.
- **A name listed that is another's is counted.** Each such VM name a Mac lists counts once on that Mac's line, like a refused key, and is said once in the log. A name This Mac comes to have after it was held is removed at once and said, and counts when that Mac lists it again.
- **A shared name accuses no one.** A VM name two other Macs both say is its own Needs-you line, one per name, naming those Macs and saying that neither's is shown until one is renamed. It is counted on no Mac's line, carries no gesture and no advice to forget a Mac, and ends when one says the name no more. A key or a need of a VM another Mac says and this one does not is still an attempt, and counted.
- **A VM no machine lists is not counted.** A Mac's new or deleted VM is one until its list says so; it stays in the log.
- **An Overview is of the Mac its key names.** Another Mac's Overview is held under its key's name, whatever its head says, and without any need whose machine, or the machine its gesture runs at, is neither that Mac nor a VM it is held as listing: the need is removed where the slice is admitted, never aimed elsewhere, so the pages and the window's views never read it. A need that speaks for This Mac, a VM This Mac has, another Mac or its VM counts once per machine named on that Mac's line; one of a VM no machine lists waits for the list and is not counted.

A stream removes only a copy it wrote. What an earlier engine remembered is judged again by these rules when it is taken and when it is replayed.

A key a Mac names gone is judged by what it would remove: one that Mac's own link wrote goes; one another Mac's link wrote, or This Mac's own, stays and counts as a refusal; one no one holds removes nothing and is neither counted nor said, so a Mac that renames or deletes a VM whose name was shared is accused of nothing.

Three things stay false until a machine is addressed by its Mac and its name, which is a change of the wire and a decision of its own. A Mac can make another Mac's VM of the same name disappear from This Mac's views by saying it has that name: a denial that is shown, on a line naming both. A VM's slices dropped while its name was shared return at that Mac's next change, not at the rename, and a claimant that is offline keeps the name shared by its last list until it is forgotten. `station machines` lists what each Mac answers, unfiltered. And an act by a bare name goes to the one other Mac that lists it, This Mac's own names first and a name two Macs list refused as ambiguous.

The state revision does not move: a Mac of the same release exports nothing else, so it is copied as before. `engine.hello` and `engine.read` gain two optional fields, `refused` and `shared`, each absent while it has nothing to say.
