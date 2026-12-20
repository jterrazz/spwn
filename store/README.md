# store

The built-in source of what a machine or an agent can have, in four sizes that nest: an image, a plugin, a plugin pack, a template.

| To provide             | Write                             | Example                                           |
| ---------------------- | --------------------------------- | ------------------------------------------------- |
| A starting system      | An [image](images/README.md)      | [Ubuntu](images/ubuntu-24.04.yaml)                |
| One installable item   | A [plugin](plugins/README.md)     | [Git](plugins/git.yaml)                           |
| A group of plugins     | A [pack](packs/README.md)         | [Agent base](packs/agent-base.yaml)               |
| An example combination | A [template](templates/README.md) | [Agent workspace](templates/agent-workspace.yaml) |

## Owns

- Built-in data read by the [Library](../primitives/library/README.md).
  The [zone](zone.yaml) defines the four kinds. A kind's declaration and an individual
  file's availability answer different questions.
- Extra files carried with a plugin and the [registered effects](store.ts) that need code.

## Never

- Runs the install on a machine. The [plugin brick](../core/machine/plugin/README.md)
  selects the method and plans the work.
- Imports an engine or extension to implement an effect.

## How do I add an item?

Read a file of the same kind and its owner's contract. Keep references by name.
For example, the workspace template names an [Ubuntu image](images/ubuntu-24.04.yaml)
and the [agent-ready pack](packs/agent-ready.yaml). It illustrates the format.
The [agents](agents/README.md) and [teams](teams/README.md) folders reserve space for drafts.

For a plugin start with the [manifest](../docs/reference/plugin-manifest.md).
For a script, [check what the plan covers](../core/machine/plugin/README.md#what-does-a-direct-plugin-plan-cover).
The publisher can change a download at the same URL after review.
A setting that needs a procedure also needs code beside the manifest.
Use [the plugin API](../core/plugin/README.md) and register the effect in [store.ts](store.ts).

## Which effect should I read?

| Procedure                                  | Example                                                                                                          | What to check on undo                                                             |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Manage a block                             | [Authorized key](plugins/authorized-key/effect.ts)                                                               | [An edited block stays with the user.](specs/authorized-key/held/)                |
| Include a file after existing Git settings | [Identity](plugins/git-identity/effect.ts) and [signing](plugins/git-signing/effect.ts)                          | [The user's own entries survive.](specs/git-identity/after/)                      |
| Change Mac preferences                     | [Dock](plugins/dock/effect.ts)                                                                                   | Check the list of apps and automatic hiding independently.                        |
| Change a system setting                    | [Firewall](plugins/firewall/effect.ts) and [restart after power loss](plugins/restart-after-power-cut/effect.ts) | [Keep the original choice across repeated applications.](specs/admin/given-back/) |
| Change a value per power source            | [System sleep](plugins/never-sleeps/effect.ts)                                                                   | Restore only waits that still have the value Spwn left.                           |

Exercise the procedure in [a manifest case](../core/plugin/specs/schema/manifest.cases.yaml)
and the [store specs](specs/). The [admin proofs](specs/admin/rooted/) check which
steps need authorization. Keep the [two admin declarations](../core/plugin/README.md#does-the-effect-need-admin-rights)
together when you change a setting.

## What goes into a build?

The [store generator](../app/engine/__tests__/__setup__/stored.ts) embeds files below the
carried folders, including their READMEs. This top-level page stays outside that payload.
After a data change run `make generate` and check the [embedded store](../app/engine/__tests__/stored.test.ts)
against the source bytes.
