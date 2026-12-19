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
- With an isolated test account, check a [plan with two admin steps](../../core/machine/machinefile/specs/machinefile/root/).
  Record whether one request covers both steps, refusal runs neither and the rights
  end after completion, failure or interruption. Check the [root operations](../../core/engine/system/specs/root/)
  before interpreting the result.
