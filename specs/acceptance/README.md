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
