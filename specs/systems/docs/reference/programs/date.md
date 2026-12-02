# date

`date`, on both systems: `-u` in ISO 8601 to the second, the moment the machine's clock says, in UTC; and `+%z`, the offset of its time zone from UTC, which every ground holds at UTC, so `+0000`. A state whose clock says no moment is unproven. It reads nothing of a machine.

Runs on ubuntu-24.04 and macos.

Slices of the state it declares: [clock](../slices/clock.md).

## Claims

- `date -u +%Y-%m-%dT%H:%M:%SZ`: attested on ubuntu-24.04, attested on macos
- `date +%z`: attested on ubuntu-24.04, attested on macos

## Cases

### offset

the offset of the machine's time zone from UTC, which a fresh guest keeps at UTC

Case file: `programs/date/cases/offset.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `date +%z`, which answers exit 0.

Standard output:

```text
+0000
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, date (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, , at 2026-12-02T10:31:09Z

### utc

the moment the machine's clock says, in UTC to the second

Case file: `programs/date/cases/utc.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `date -u +%Y-%m-%dT%H:%M:%SZ`, which answers exit 0.

Standard output:

```text
{{iso8601}}
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, date (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, , at 2026-12-02T10:31:09Z
