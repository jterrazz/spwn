# core/plugin

The one API a plugin of the store is: the manifest its document is read as, and what its code is written with.

| To change                       | Start with                                                                                        |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| The fields a plugin can declare | [Manifest](manifest.ts) and [reference](../../docs/reference/plugin-manifest.md)                  |
| An effect implemented in code   | [Effect](plugin.ts) and [blocks](block.ts)                                                        |
| What happens during install     | [The machine's plugin brick](../machine/plugin/README.md)                                         |
| What a document proves          | [Cases](specs/schema/manifest.cases.yaml) and [coverage](../../docs/reference/schema-coverage.md) |

## Owns

- The manifest description and the types a plugin author uses.
  The description also produces the [JSON Schema](manifest.schema.json).
- An effect's way of setting and taking back a value. Command effects declare
  steps and their writes. Block effects supply content for the core to manage.

## Never

- Executes a package manager or edits a machine.
- Accepts a command effect whose writes are unknown. An admin effect also needs
  admin steps with absolute program paths.

## Does the effect need admin rights?

Pair `sudo: true` on the setting in the [manifest](../../store/plugins/firewall.yaml)
with `admin: true` on its [effect](../../store/plugins/firewall/effect.ts). Both set
and undo must declare their writes and run as admin steps by absolute program path.
An admin effect cannot manage blocks. These declarations describe the request.
The machine still needs authorization to carry it out.

## What travels with an API change?

Inspect the [API declaration](api.txt) and regenerate it after a change.
A manifest identifies its kind. The API version belongs to the code.
Use the [effect proof](specs/effecttest/proof/) for a procedure and
the [schema cases](specs/schema/) for the words a person writes.
