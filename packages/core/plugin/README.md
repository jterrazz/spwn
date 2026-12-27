# packages/core/plugin

The one API a plugin of the store is: the manifest its document is read as, and what its code is written with.

| To change                       | Start with                                                                                           |
| ------------------------------- | ---------------------------------------------------------------------------------------------------- |
| The fields a plugin can declare | [Manifest](manifest.ts) and [reference](../../../docs/reference/plugin-manifest.md)                  |
| An effect implemented in code   | [Effect](plugin.ts) and [blocks](block.ts)                                                           |
| What happens during install     | [The machine's plugin brick](../machine/plugin/README.md)                                            |
| What a document proves          | [Cases](specs/schema/manifest.cases.yaml) and [coverage](../../../docs/reference/schema-coverage.md) |

## Owns

- The manifest description and the types a plugin author uses.
  The description also produces the [JSON Schema](manifest.schema.json).
- An effect's way of setting and taking back a value. Command effects declare
  steps and their writes. Block effects supply content for the core to manage.

## Never

- Executes a package manager or edits a machine.
- Accepts a command effect whose writes are unknown. An admin effect also needs
  admin steps with absolute program paths.

## Which declarations lead to work?

Write `kind: plugin` and a summary. Omit a contribution you do not
provide. Unknown fields are refused with a location and sometimes a
[nearby spelling](../kernel/schema/wording.ts). There is no manifest
version field or automatic conversion. Correct the file by hand.

[Cross-field rules](manifest.ts) require an app, a service, MCP servers
or at least one setting, check, file, default or skill. A service needs
a command in `provides`. Do not repeat a check or skill name, or a
domain and key pair for a default. A pack or template refers to the
plugin by name. Its contents belong in the plugin.

- Use `app.install` and `app.installed-if` for [install methods and
  probes](../machine/plugin/README.md#can-a-probe-skip-an-install).
  A manager names the install keys it supports. Where several readable
  plugins can supply a setting or manager, [the first by name](held.ts)
  wins across sources. Check names follow [stricter rules](../machine/overview/README.md#what-does-an-unknown-check-mean).
- `internal: true` marks a dependency such as [Bun](../../../store/machines/plugins/bun.yaml).
  It excludes the plugin from the [main import draft](../machine/plugin/README.md#what-does-import-write).
  The flag is no access restriction.
- `permissions` names what the app needs allowed on a Mac before it works.
  Declare one only when the app is useless without it. The plan says it,
  and the install [says where](../machine/plugin/README.md#who-allows-what-an-app-needs)
  in System Settings. Spwn gives no permission and cannot read whether one
  was given. Its own [Mac permissions](../engine/permissions/README.md) are separate.
- `app.bundle` is the name a person finds the app by.
- `app.updates` is a note. No install, check or update reads it yet.
- A [service declaration](contents.ts) can name cookie domains and
  names. Omitting names describes every cookie on the listed domains.
  Never put cookie values or secrets in the manifest. This build has
  no service relay or browser session provider for these declarations.
  Do not assume a script will keep data on the host.

## How do I add an installer file?

Place [the installer](../../../store/machines/plugins/git/scripts/install.sh) in the plugin's
`scripts/` folder. For `plugins/tool.yaml` the folder is `plugins/tool/scripts/`.
For `plugins/tool/plugin.yaml` it is the same folder.

```yaml
kind: plugin
summary: A command for Linux.
app:
    install:
        script:
            - family: linux
              from: scripts/install.sh
              installed-if: { path: ~/.local/bin/tool }
```

Choose one source per entry. Use `url` for a publisher's installer, `from`
for a reviewed file or `run` for an inline command in a single-file plugin.
Only `url` accepts `shell`. The plugin can provide separate installers named
`install-macos.sh`, `install-linux.sh` or `install-debian.sh` matching the
entry's `os` or `family`. Read [what approval covers](../machine/plugin/README.md#what-does-a-direct-plugin-plan-cover).

Never put a short secret in an address. A plan hides it but shows the
plugin's sum, which a reader could test guesses against. Use a long
random token or a sign-in instead.

## Does the effect need admin rights?

Pair `sudo: true` on the setting in the [manifest](../../../store/machines/plugins/firewall.yaml)
with `admin: true` on its [effect](../../../store/machines/plugins/firewall/effect.ts). Both set
and undo must declare their writes and run as admin steps by absolute program path.
An admin effect cannot manage blocks. These declarations describe the request.
The machine still needs authorization to carry it out.

The [store rule](../../../specs/architecture/__setup__/rules/manifests.ts)
checks for a setting marked `effect: true` and an `effect.ts` beside
the manifest. The [zone](../../../store/zone.yaml) allows only this plugin
API from other zones. It shares the kernel step type with extensions.
A plugin cannot import the extension API for a machine handle, grant,
call or page. The core runs the steps. A command effect needs an undo.
A block effect cannot also return set or undo commands.

A block needs a clean path below the home, outside Spwn's own folders,
mode `0600` or `0700`, a comment marker and at least one line. Keep line
endings out of the lines. A valid block still needs a [home adapter](../machine/setting/README.md#can-a-plan-detect-a-hand-edit).

## What travels with an API change?

Inspect the [API declaration](api.txt) and regenerate it after a change.
A manifest identifies its kind. The API version belongs to the code.
Use the [effect proof](specs/effecttest/proof/) for a procedure and
the [schema cases](specs/schema/) for the words a person writes.

Add a manifest field when a plugin needs it. Compare [store usage](../../../docs/reference/api-coverage.md#plugins)
with [schema coverage](../../../docs/reference/schema-coverage.md#plugin).
The inventory lists keys actually written. It cannot prove the behavior
of every field. The [pending list](specs/schema/pending.txt) records
missing cases and is limited by the [ceiling](../../../specs/architecture/ceilings.txt).
Regenerate with `make generate`. The [surface check](../../../specs/architecture/surface/documents.test.ts)
compares both the page and JSON Schema byte for byte.

For listed values, the [effect checks](specs/effecttest/proof/__setup__/check.ts)
exercise command effects on fake systems. They check declared writes,
undo and setting again after interruption at step boundaries. Block
cases check the returned blocks. A declaration with no listed values
needs its own tests. These checks cannot guarantee recovery on a live
machine.
