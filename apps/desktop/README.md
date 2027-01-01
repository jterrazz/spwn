# desktop

The one desktop app of the program: its window, the Guide of its first launch and its menu bar, with one entry per system.

| To change                        | Start with                                                                                                        |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Startup and choosing a source    | [Launch](src/composition/launch.ts) and [composition](src/composition/compose.ts)                                 |
| First launch                     | [Guide](src/composition/guide.ts) and [the shell](src/application/gateway/shell.ts)                               |
| A page, tab or confirmation      | [Window](src/infrastructure/inbound/window/README.md)                                                             |
| The engine process and menu bar  | [Native host](native/README.md)                                                                                   |
| What a window action may ask for | [Exposed actions](src/infrastructure/outbound/engine/fleet/exposed.ts) and [the native check](native/src/next.rs) |

## Owns

- The [macOS entry](src/macos.ts), the window and the parts of the app outside it.
- How a launch draws the fleet or explains why the engine could not start.
- The [build scripts](specs/bench/) that assemble the two app channels.

## Never

- Supplies a fixture fleet to the macOS release entry.
- Assumes an action can run just because a page can display a button.

## Which data does the window draw?

A release reads the engine. It ignores the development options and takes
command names from the [build channel](../../packages/core/kernel/program/channels.ts).
Use the display API for each command in a chain. [Vite](vite.config.ts) defaults
to Next for source builds and uses release names for the browser proof.
Only demo mode swaps in the development entry for the app.

[Spwn Next Dev](specs/bench/build-dev.sh) uses the Next channel and a separate
bundle id. The [build](native/build.rs) rejects the release channel with `dev`.
The development entry uses the fixture unless asked for `--source engine`.
Use `--variant real` for one simulated Mac with no guests or Machinefile,
`--variant calm`, `--variant unserved` or the default `drawn` for fixtures.
`--page <route>` goes straight to that route and skips the Guide for this launch.

Otherwise the window opens on the saved route or, if none was saved, the
Command post. The [Guide](src/infrastructure/outbound/around/guide.ts) returns
until you finish it. The app keeps the route and completion mark separately.
Walking away midway leaves the Guide unfinished. The shell reports this Mac
and its permissions. Setup that asks for approval needs your answer.
Permission reads run on launch and focus. The window
[reports the results](src/infrastructure/outbound/engine/told.ts) to the engine
even outside the Guide. An unread permission tells you nothing about access.

A missing engine reading stays unmeasured. Do not fill it from a fixture.
If the engine cannot start, the [window](src/composition/refused.ts) checks
the shell's reason after two seconds. After three such waits it doubles
the interval up to one minute. Only certain refusals
offer [memory recovery](native/README.md#when-can-i-set-the-memory-aside).
The startup and quit questions need their own tests beyond the demo.
The [Linux entry](src/linux.ts) is an outline. No Linux desktop ships.

### When does the window ask again?

Machines, ports and needs come from one watch, [`facts.watch`](../../packages/core/engine/facts/README.md).
The engine tells each one when it changes, and only its row is drawn
again. A read that is not a fact yet is asked as before, through the
[same store](src/infrastructure/outbound/engine/store.ts).

A machine stopped outside Spwn shows within three seconds.

The window hangs up when hidden, covered, minimized, closed or locked. On
return the page is as you left it, dated, and only what changed is sent.

The first picture is the last list of machines you saw. It is written when
the window hides or closes, for the build that wrote it, and holds names,
states and sizes. Needs and ports may hold private words, so they are not
kept.

You can press an action on a dated picture. The window waits for a true
list, then sends the action if that machine still offers it. Otherwise it
says why, and sends nothing. A question that wants your yes or a name you
type waits for that list first. An action already sent can still finish.

Every read has one [bounded reader](src/infrastructure/outbound/engine/deadline.ts).
It says it is slow after four seconds and stops after thirty. The machine
list is then asked again on its own. A linked device can be unlinked while
the list of devices is fresh, even if the machine list fails.

While no engine answers, a visible window looks for it at least every four
seconds. A list that fails on a running engine backs off to a minute.
Readers share the fleet, operations and engine watches. The status check
settles at half a minute, and asks at once when any call loses the engine.
A hung engine leaves **Engine ready** within 34 seconds. CPU and memory charts for one
machine and span share an Activity read and refresh once a minute.
A stopped machine is asked for none. Their
figures stay when it is slow or fails, dated from when they were read.
The engine keeps collecting history independently of the window. A seen
window also reads its own clock, so a wake with no event counts as a return.

## How do I check an action?

Read the [fleet commands](src/application/fleet/commands.ts), the form the adapter
can send and the native check together. The native host accepts only listed
calls and input forms, as [two lists](native/src/next.rs) name them.
A generated action alone grants no permission.
Before it asks, the window reads the plan of the nine actions in `PLANNED`.
A plan carries no approval and changes nothing. The question opens with your press
and says it is reading. If the engine refuses the plan, it closes and the page says why.
A refusal stays in the window until you dismiss it, you take the way out it offers or the
same act succeeds.
Keep is available for a known local guest.
Rebuild stays disabled. [ADR-042](../../docs/decisions/042-a-rebuild-keeps-the-original-disk-through-the-first-boot.md)
explains the required guarantees.

The [application](src/application/) owns the fleet interface and routes.
Keep rendering in inbound adapters and engine and shell access in outbound
adapters. Neither the application nor the outbound adapters import the views.
[Composition](src/composition/compose.ts) joins them. Keep machine rules in
the core and runtime environment reads in its process adapter.

Use [window stories](specs/website/window/) for presentation and
[the VM checks](../../docs/guides/test-on-a-real-system.md#what-needs-a-macos-vm) for the native host.

Text, part names and frame widths are shared across window references. Each
coordinate is exact. Core Text and FreeType place the same glyphs differently,
so a reference can store the Linux positions that differ under `linux`.
For a deliberate layout change, review both widths and both engines. Record
with `pnpm run stories:record --states <file>` in this directory on macOS first
and then on Ubuntu 24.04 with the pinned Playwright browsers and DejaVu Sans.
Pass `--out <folder>` for a dry run. The Linux recorder refuses changes to
the words, the part list or the frame width.

## What does Spawn it approve?

[Creation](src/application/fleet/creation.ts) reads the selected file again
when you press the button. A different file, version, preview or permission
to install in one step sends you back to the sheet before a machine is made.
Each machine gets its own approval for the work you saw.

For a verified built-in job, [setup](src/application/fleet/setup.ts) starts
the new computer, checks the current plan against the named tools and
runs checks after installation. Automatic installation covers direct
versioned uv and Bun steps for those tools. Extra steps such as pack
dependencies need review. Use **Details** for **Create only** and size
overrides. If the file cannot be verified, the sheet offers creation alone.
The button says so when it will download a system first.
After an interruption, **Continue** walks the steps that remain and asks
before each one. Declining one stops the rest.

## Which limits should I expect in the window?

| Control         | Limit on the engine source                                                                                                                                                                                                                                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health          | Reads `checks.list`. **Check now** and a device's **Try now** send no approval. [Linking](../../packages/core/engine/device/README.md) records an outbound SSH route. Pairing concerns admission.                                                                                                                            |
| Rules           | Switches and the upkeep hour are local. For [automatic deletion](../../docs/guides/approve-a-change.md#when-can-spwn-delete-a-disk-on-its-own), the warning appears at confirmation, and under a rule while it is on. Cancel has focus. Only **Turn on** sends consent.                                                      |
| Journal         | Actor, rule and elapsed time appear only when recorded.                                                                                                                                                                                                                                                                      |
| Made by another | [A machine another one made](src/application/fleet/family.ts) stands under it. A maker that is deleted, unknown or in a loop leaves it in the normal list. Its page drops the date once the Journal no longer keeps the creation.                                                                                            |
| Extensions      | Public plugin settings are separate from extension policies. [Refresh](src/infrastructure/inbound/window/pages/extensions/choices.tsx) retries pending work. A returned replacement digest prompts for approval again.                                                                                                       |
| Turning off     | [Each tab](src/infrastructure/inbound/window/tabs/extensions/turned.tsx) says whether its extension is on for that machine and what decided it. A Machinefile that decides leaves no button. The list of tabs does not mark the ones that are off.                                                                           |
| Freeing space   | On this Mac it empties only `.cache`, from its own row, once you type its name. A machine empties what its tools rebuild. Only the folder npm left behind can be moved.                                                                                                                                                      |
| Held by a plan  | Freeing, moving, removing a job, stopping a share, signing out and turning an extension [send back the mark](src/application/fleet/replanned.ts) of the plan shown. If it changed since, nothing is done and the new plan is asked. A plan with no mark asks nothing.                                                        |
| Jobs            | The window removes a named job of a machine once you type its label. It never offers to remove a job of this Mac, nor one of Spwn's own.                                                                                                                                                                                     |
| Machinefile     | [Keep](src/infrastructure/inbound/window/tabs/machinefile/selection.tsx) skips whole keys for one review. An empty selection or plan runs nothing here. Apply sends the reviewed keys and digest in order. **Include removals** with no skips targets the whole file, and removal needs one local target and its typed name. |
| Settings        | **Open at login**, the menu bar icon and the notices wait for a successful read. The app stores the last two in its own macOS preferences.                                                                                                                                                                                   |
| Open terminal   | [Open terminal](src/infrastructure/inbound/window/overlays/terminal.tsx) opens This Mac or a running local guest by ID through the native shell. A remote target or a stopped guest cannot open a terminal here.                                                                                                             |
| Leftover disks  | [Machines](src/infrastructure/inbound/window/overlays/setup.tsx) lists stopped temporary guests on this Mac. Capacity can exceed the space freed. Removing a verified disk also deletes the guest. Type its ID to confirm. Spwn checks its origin, creation and size again before deletion.                                  |

If the removal preview exceeds 4,096 characters, the engine refuses it.
The [window](src/infrastructure/outbound/engine/fleet/choices.ts) receives
no digest to approve. Select fewer keys and request a
[complete preview with a fresh digest](../../docs/guides/approve-a-change.md#include-removals).

The window cannot measure historical disk usage, extension policies, Library
sectors, detached disks or detailed start and stop steps from these
reads. A device's space savings remain unavailable. Missing measurements
do not establish that the amounts are zero.
