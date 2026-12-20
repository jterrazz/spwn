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

A release uses the engine. A development entry can supply a fixture to exercise a
particular state. A launch that names a page goes straight there. Otherwise the
window opens on the saved route or, if none was saved, the Command post. The Guide
returns on these launches until you finish it. Closing it midway leaves it unfinished.

A missing engine reading stays unmeasured. An action the window cannot send
stays disabled. Check the [launch rules](src/composition/launch.ts) before adding
a development shortcut to the window.
The [Linux entry](src/linux.ts) is an outline.

## How do I check an action?

Read the [fleet commands](src/application/fleet/commands.ts), the form the adapter
can send and the native check together. Keep is available for a known local guest.
Rebuild stays disabled. [ADR-042](../../docs/decisions/042-a-rebuild-keeps-the-original-disk-through-the-first-boot.md)
explains the required guarantees.

Use [window stories](specs/website/window/) for presentation and
[the VM checks](../../docs/guides/test.md#what-needs-a-macos-vm) for the native host.
