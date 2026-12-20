# acceptance

The built program on a real machine, story by story, before a release.

## Owns

- Scenarios that require the built programs and an isolated test account.
- [The pending list](pending.txt) of stories awaiting evidence from a real run.

## Never

- Uses a person's Mac, account, devices or credentials as a fixture.
- Treats a successful build or an in-memory test as a completed acceptance run.

## Which scenario should I read?

| Boundary                          | Scenarios                               |
| --------------------------------- | --------------------------------------- |
| A Mac staying awake               | [Awake](awake/)                         |
| Two installations sharing a Mac   | [Installation isolation](beside-today/) |
| Pairing and local grants          | [Device](device/) and [vault](vault/)   |
| A signed upgrade                  | [Engine](engine/)                       |
| Boot, network and guest placement | [Hypervisor](hypervisor/)               |

Read the specific scenario before choosing an environment. If the required system
or permission is unavailable, keep the case pending. Record what was actually observed
and which build ran before treating a scenario as proved.
See [Test](../../docs/guides/test.md) for what the normal checks exercise.

## Which app owns the permissions?

This case still needs a logged-in session in a disposable macOS VM.
The [Next channel](../../core/kernel/configuration/channels.ts) gives Spwn Next
the bundle identifier `sh.spwn.next`. The [acceptance spec](../../app/engine/specs/whole/acceptance/acceptance.test.ts)
checks that name. It cannot establish which process macOS attributes a request to.

1. Launch Spwn Next from Finder. A process started over SSH has a different launch chain.
2. Run `spwn-next permissions list`. Compare the rows with the desktop's
   [permission report](../../core/engine/permissions/README.md) and the corresponding system panes.
3. For each request, record the responsible app in the macOS privacy log and the state
   reported after the desktop refreshes. Opening a pane gives no permission.
   Record an unreadable state as such.

Keep the case pending if the evidence cannot distinguish the app from its engine
or the process that launched it.

## What else needs a real Mac guest?

- On a case-insensitive volume, put a link named `Out` in a disposable project.
  A read or write through a different capitalization of that name must leave the
  outside folder untouched. Check the [file refusals](../../core/engine/system/contract/errors.ts).

### Does authorization stay with one plan?

This manual case is pending. Use an isolated test account in a disposable
macOS VM, with no existing administrator authorization. Start the engine
from the app. Use a [plan with two admin steps](../../core/machine/machinefile/specs/machinefile/root/)
whose results are distinguishable. Record each result separately.

1. Before either step runs, expect one request naming both steps and their
   commands. On approval, both run as root in order with no second prompt.
2. While the plan is active, check that `sudo -n true` fails **from the engine**
   and independently **from another terminal**. Neither may use the child's rights.
3. After normal completion, `sudo -n true` must fail in the original session.
   Repeat after a failure in the second step and after interruption with Ctrl-C.
4. Refuse the request. Check that neither step ran and the same session has no rights.
5. In a separate run, forcibly terminate only the disposable plan's child.
   Restart the engine. Check that `sudo -n true` fails again in the original
   session. Record this separately from an orderly interruption.

Compare the observations with the [root cases](../../core/engine/system/specs/root/)
and the [startup cleanup](../../core/engine/system/composition.ts). Passing
tests on doubles cannot attest to the lifetime of a real authorization.
