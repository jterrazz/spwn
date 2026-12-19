# Window

The window renders the desktop's fleet reads and asks the application to act on a choice.

| To change                         | Open                              |
| --------------------------------- | --------------------------------- |
| The frame and navigation          | [Shell](shell/)                   |
| A destination or one of its views | [Pages](pages/) and [tabs](tabs/) |
| Shared pieces of the window       | [Parts](parts/)                   |
| A command, form or confirmation   | [Overlays](overlays/)             |

## How is a view connected?

[Composition](../../../composition/compose.ts) discovers pages and tabs.
The [fleet model](../../../application/fleet/model.ts) describes what they can read.
Use [shared components](../../../../../../ui/components/README.md) for presentation.

A view submits its choice through the application.
[Command availability](../../../application/fleet/commands.ts) can give a reason to
show an action disabled. The [adapter](../../outbound/engine/fleet/exposed.ts)
checks the form the engine and native host can carry.

## What needs to be visible?

Check the loaded, empty, waiting and refused states.
Include a disabled action and the result of a confirmation when the view changes
a machine. Use [window stories](../../../../specs/website/window/) for layout,
focus and keyboard behavior.
