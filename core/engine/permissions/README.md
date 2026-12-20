# permissions

The consents macOS gives Spwn on the Mac it runs on, each read truthfully and asked for.

In this build, the list reflects the latest desktop report. Some states cannot be read. Opening System Settings does not grant consent.

## Owns

- The [permission catalogue](internal/domain/permission.ts) and
  [the last report from the desktop](internal/application/permissions.ts).
- The request to open the corresponding pane of System Settings.

## Never

- Asks macOS for consent while listing permissions.
- Grants a permission or treats opening a pane as success.

## Why does the list say a permission could not be read?

The [desktop report](../../../app/desktop/src/infrastructure/outbound/engine/told.ts)
replaces the preceding report. Missing or unknown states become `not-read`.
Distinguish that from `not-asked`, a refusal (`missing`) and `granted`.

| Permission    | System Settings pane              | Required |
| ------------- | --------------------------------- | -------- |
| Local Network | Privacy & Security, Local Network | Yes      |
| Open at login | General, Login Items              | No       |
| Notifications | Notifications                     | No       |
| Touch ID      | Touch ID & Password               | No       |

For Local Network, an allowed [desktop probe](../../../app/desktop/native/src/reach.rs)
maps to `granted`. A refusal and an unreachable network can look alike and
map to `not-read`. The CLI's `permissions ask` opens a pane for a known
permission unless already granted. Check the [reported state](../findings/README.md)
again after a change.

Compare the [report](specs/permissions/tell/), [list](specs/permissions/list/)
and [request](specs/permissions/ask/) specs.
