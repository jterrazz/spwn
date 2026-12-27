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

The [desktop report](../../../../apps/desktop/src/infrastructure/outbound/engine/told.ts)
replaces the preceding report. Missing or unknown states become `not-read`.
Distinguish that from `not-asked`, a refusal (`missing`) and `granted`.

| Permission    | System Settings pane              | Required |
| ------------- | --------------------------------- | -------- |
| Local Network | Privacy & Security, Local Network | Yes      |
| Open at login | General, Login Items              | No       |
| Notifications | Notifications                     | No       |
| Touch ID      | Touch ID & Password               | No       |

For Local Network, an allowed [desktop probe](../../../../apps/desktop/native/src/reach.rs)
maps to `granted`. A refusal and an unreachable network can look alike and
map to `not-read`. The CLI's `spwn permissions ask` opens a pane for a known
permission unless already granted. Notifications macOS never asked for are in no
list yet, so it opens nothing and leads to **Allow** in the app's Settings.
macOS has no address for the list of Local Network: Privacy & Security opens,
then scroll to Local Network and select it.
Check the [reported state](../findings/README.md)
again after a change.

Compare the [report](specs/permissions/tell/), [list](specs/permissions/list/)
and [request](specs/permissions/ask/) specs.

## Who can grant access?

These permissions apply to the app on This Mac. Neither a machine name
nor a plugin permission belongs here. The [manifest](../../plugin/manifest.ts)
has separate names (`accessibility`, `screen-recording` and
`full-disk-access`). Installation alone gives no evidence that macOS
granted them.

[Listing](internal/application/permissions.ts) runs no system program,
sends no probe and opens no prompt. `permissions.tell` is an internal
local action outside the extension API. It replaces the engine's in-process
report without confirmation. Before a report, after an engine restart
and when the report cannot be read, expect `not-read` and a reason.
An old report can remain until a new one arrives. No reading here verifies
that an app currently has access. The engine names `permissions` as a
[guard](../engine/internal/application/channels.ts) but has no remote
permission calls to advertise.

Use the exact name from the list. A granted row offers no action. A
`not-asked` row offers **Ask**. Other states offer **Open System Settings**.
`spwn permissions ask` tries [the same system opener](internal/infrastructure/macos/settings.ts)
even for a permission never requested. Unknown names, an existing grant
or failure to open the pane can stop the call. The app may appear in a
pane only after it asks.

The [desktop](../../../../apps/desktop/native/README.md#when-does-macos-ask-for-access)
has its own controls. A Local Network probe can trigger a system prompt.
An unread result alone raises no individual need. Notification delivery
requires authorization or provisional access. The owner's **Allow**
action can request authorization. Use the [Mac acceptance case](../../../../specs/acceptance/README.md#which-app-owns-the-permissions)
to check which app receives a grant and whether the next report reflects
it. A test double cannot establish either.
