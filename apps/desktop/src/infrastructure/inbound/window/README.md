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

## Where do the files in Machinefiles come from?

**Machinefiles → Files** lists the folders the engine has open, starting with
your own. The engine reads them and says when a file changes. The window never
reads a disk and keeps no copy. **Open folder** is there only in the app on
your Mac, which shows the macOS panel. **Close folder** makes Spwn forget the
folder and deletes nothing. A folder is titled by its name on the disk, whatever
name the engine gave it for a command. A folder that cannot be read stays listed with
[what to do](pages/library/troubled.ts).

## How does the window change a Machinefile?

The page of a file lists [what it is made of](pages/library/composition.tsx): its
base, its size, what its machines may do, its packs and its plugins, each with the
file that gives it. **Add**, **Remove** and **Change** ask the engine for a plan and
draw it in the same place: the lines, then the files and the machines it touches.
**Write to the file** sends that same change with the sum of the text the plan was
read from. When somebody else wrote in between, the engine refuses, the page reads
the file again and asks again. Nothing changes in a machine until you review and
apply the file there.

Scopes and protection are shown here and changed in the file. **Open in your editor**
hands the process a name, never a path.

## How does a Machinefile draft work?

In **Machinefiles → Files**, import a single YAML file, start a blank draft
or adapt a template. Import reads a copy. Folder registration and live reads
belong to the engine. A draft never writes to
the original file.

The [editor](shell/composer.tsx) shows the values in one file. Its dependency
view follows the bundled definitions and keeps each immediate requester.
It does not resolve parents or inspect installed programs. For the current
format a list replaces its parent's list. Removing its last entry keeps
an empty list. **Use inherited plugins** removes that override.

Drafts are [kept on this Mac](shell/kept.ts), in the app alone. The one left
open is kept as it changes and is offered again after a restart. **Save draft**
keeps it under its name. When this Mac cannot keep a draft, the editor says so.
Text that can no longer be read is put aside, and the list says that too.

**Save to a folder** makes it a real Machinefile, in your own folder or one you
opened. [The question](shell/draft-saving.tsx) shows the plan of the engine: the
path, the names not found, what it gives, then the whole text. What its
machines may do comes first, and a part that is empty is left out. The mark of that
plan goes with the write. If anything changed since, the new plan is shown and
**Save** has to be pressed again. The draft leaves the drafts only once its file
is written. No machine changes, and nothing is committed.

**Copy YAML** puts the text on the clipboard. If it is unavailable, open **YAML**
and copy the text manually.
The [YAML writer](shell/source.ts) preserves unedited source text and patches
changed fields. Check the **Changes** tab against the starting file.

Size defaults may be partial. A device estimate needs an explicit image,
a positive core count, memory and disk. It reads M, G and T in powers of 1024
and requires a whole number of gigabytes for disk. Only an engine plan for
a chosen target can establish which actions are needed. Editing applies none.

## Which views can be shown independently?

The [Workshop](../../../../../../workshop/README.md) draws value-only UI with the browser adapter. Keep routing, reads, confirmation and command execution in the feature. For example, the creation overlay maps its steps to CreationPlan, passing formatted content as slots. CommandOption accepts a reason or an enabled callback. SwitchRow receives a readable setting or the reason the feature could not read it.
