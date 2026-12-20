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
value per creation survive a [normal reset](../../engine/memory/README.md#what-does-reset-erase). A stopped machine may still be behind.
Check [level specs](specs/setting/levels/) for that transition.

## Which choice wins?

A setting in the followed Machinefile takes precedence. Otherwise
[resolution](internal/domain/level.ts) checks the machine's own choice,
the device and its machines (`--with-machines`), then all machines of this
engine (`--all`). A choice on the device alone stays there. Use one scope
at a time. `--all` cannot take an explicit machine.

Run `spwn settings levels timezone` to inspect the choices. Changing a
shared level saves the choice before attempting individual machines.
Inspection can report `unknown` and `pending`. A stopped guest can stay
pending until you run `spwn settings refresh timezone --on dev` while
watching. A shared change does not retry unrelated pending work.

For a shared removal or a return to inheritance, read the
[question](internal/application/review.ts) shown with `--yes`. Check both
the known and possibly affected machines. Repeat only with the same scope,
`--seen <digest>` and bare `--yes`. A changed snapshot requires a new review.
Check the per-machine results for any machine still unreachable.
A fallback to the same value can change ownership without rerunning the
effect. Admin steps require an authorized Machinefile plan.

## Where does the procedure live?

A plugin can supply an [effect](../../plugin/plugin.ts). The setting brick resolves it,
checks where it may run and applies its steps or blocks.
Use [block specs](specs/setting/blocks/) for changes to existing files and
[admin specs](specs/setting/admin/) for actions needing authorization.
