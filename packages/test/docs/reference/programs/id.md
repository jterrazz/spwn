# id

`id -u`, on both systems: the number of the machine's user. A state that names none is refused. It reads nothing of a machine.

Runs on macos.

## Scenarios

- `id -u`: attested on macos

## Cases

### user-seeded-on-darwin

the number of the Mac's user is the one its account has, 502 on the guest of a real run

Case file: `programs/id/emulated/user-seeded-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Environment: `HOME=$WORKDIR`.
- Starts from the states `accounts` as `{"home":"/Users/admin","uid":502,"users":[]}`.

Run 1: `id -u`, which answers exit 0.

Standard output:

```text
502
```

Status:

- macos: attested by runner `ab743d81` on macOS 26.6.2, at 2026-12-02T13:20:00Z
