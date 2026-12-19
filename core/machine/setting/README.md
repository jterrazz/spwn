# setting

The settings of a machine, each one a named value that is set, read and taken back.

## Owns

- [Setting calls](contract/settings.ts) that read, apply and take back a named value.
- [Levels](contract/levels.ts), the choice a machine inherits and the pending work
  a watched refresh can apply.
- [Managed blocks](internal/application/blocks.ts) and the evidence of what was written.

## Never

- Applies a pending inherited change while answering `settings.show` or `settings.levels`.
- Uses a level to authorize an admin step.
- Removes a block as unchanged when its contents have been edited by hand.

## Which operation should the face ask for?

| Intent                                        | Call                          |
| --------------------------------------------- | ----------------------------- |
| Inspect the value                             | `settings.show`               |
| Inspect competing choices and pending work    | `settings.levels`             |
| Apply a missed choice while the owner watches | `settings.refresh`            |
| Set a value directly                          | `settings.set`                |
| Give back the changes Spwn still owns         | `settings.unset` with consent |

[ADR-041](../../../docs/decisions/041-a-watched-refresh-applies-a-pending-setting.md)
explains the split between reading and acting. The saved choices and last inherited
value per creation survive reset. A stopped machine may still be behind.
Check [level specs](specs/setting/levels/) for that transition.

## Where does the procedure live?

A plugin can supply an [effect](../../plugin/plugin.ts). The setting brick resolves it,
checks where it may run and applies its steps or blocks.
Use [block specs](specs/setting/blocks/) for changes to existing files and
[admin specs](specs/setting/admin/) for actions needing authorization.
