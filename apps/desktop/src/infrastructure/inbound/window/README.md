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
Export `module` from `pages/*/page.tsx` or `tabs/*/tab.tsx`. Do not add a
manual list. Use [`usePage()`](shell/context.tsx) for the fleet gateway,
clock, routing, tabs, live region, work and confirmation. Extend `PageContext`
in the shell when needed. A page must not reach around it for data.
Use `useRead` to follow an answer while mounted. Leave pending values blank
and never substitute the demo on the engine source.
The [fleet model](../../../application/fleet/model.ts) describes what they can read.
Use [shared components](../../../../../../packages/ui/components/README.md) for presentation.

A view submits its choice through the application. Send actions through
`ask`. Without a confirmation overlay the [fallback](shell/ask.tsx) announces
the action and runs nothing. Use `begin` to track work the page cannot await.
[Command availability](../../../application/fleet/commands.ts) can give a reason to
show an action disabled. The [adapter](../../outbound/engine/fleet/exposed.ts)
checks the form the engine and native host can carry.

## How does navigation work?

The [address](shell/address.ts) records routes under `#/`. Navigation pushes
an entry and focuses the page heading. Filtering replaces an entry. Back and
Forward use browser history. The [router](../../../application/routes/route.ts)
lands a short address on its page. A missing machine tab falls back to Overview.
If no page handles a route, the shell offers a link to the Command post.
Below 720 px the navigation uses a [drawer](shell/drawer.ts).

## What needs to be visible?

Check the loaded, empty, waiting and refused states.
Include a disabled action and the result of a confirmation when the view changes
a machine. Use [window stories](../../../../specs/website/window/) for layout,
focus and keyboard behavior.

A window where nothing happens is still. The ghost moves once, under two
seconds, when its pose turns. Movements that last as long as an act are drawn a
few images a second and are listed, each with the state that ends it, in
[the rule of the build](../../../../../../specs/architecture/__setup__/rules/still.ts).

## How does a Machinefile draft work?

In **Machinefiles → Files**, open a folder or import a single YAML file. The
[folder reader](shell/folders.ts) takes a read-only snapshot of the manifests
in `machinefiles/`, `plugins/` and `packs/`. It also recognizes an item folder
containing a manifest such as `plugins/example/plugin.yaml`. Invalid files
stay listed with the reason. Choose the folder again to refresh the snapshot.
Its editable source name applies to this window. It never registers a path
with the engine or reads Git metadata, scripts or included files.

The [editor](shell/composer.tsx) shows the values in one file. Its dependency
view follows the available definitions and keeps each immediate requester.
It does not resolve parents or inspect installed programs. For the current
format a list replaces its parent's list. Removing its last entry keeps
an empty list. **Use inherited plugins** removes that override.

Save a local draft for this window, or export YAML for a lasting copy.
The [YAML writer](shell/source.ts) preserves unedited source text and patches
changed fields. Check the **Changes** tab against the starting file. A capacity
estimate needs an explicit image and size. Only an engine plan for a chosen
target can establish which actions are needed. Editing a draft applies none.

## Which views can be shown independently?

The [Workshop](../../../../../../workshop/README.md) draws value-only UI with the browser adapter. Keep routing, reads, confirmation and command execution in the feature. For example, the creation overlay maps its steps to CreationPlan, passing formatted content as slots. CommandOption accepts a reason or an enabled callback. SwitchRow receives a readable setting or the reason the feature could not read it.
