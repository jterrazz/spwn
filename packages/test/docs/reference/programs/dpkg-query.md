# dpkg-query

`dpkg-query --show`, the version of a package the state holds, or that none was found, exit 1; it reads every package and its version.

Runs on ubuntu-24.04.

## Scenarios

- `dpkg-query --show --showformat=${Version}\n <name>`: attested on ubuntu-24.04

## Cases

### version-of-a-package-held

the version of a package the system holds, on a line of its own

Case file: `programs/dpkg-query/cases/version-of-a-package-held.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `dpkg-query --show --showformat=${Version}\n git`, which answers exit 0.

Standard output:

```text
1:2.43.0-1ubuntu7.3
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, Debian dpkg-query package management program query tool version 1.22.6 (arm64)., at 2026-12-01T01:23:40Z

### version-of-none

a package the system does not hold is said on stderr, and dpkg-query exits 1

Case file: `programs/dpkg-query/cases/version-of-none.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `dpkg-query --show --showformat=${Version}\n nosuchpkg`, which answers exit 1.

Standard error:

```text
dpkg-query: no packages found matching nosuchpkg
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, Debian dpkg-query package management program query tool version 1.22.6 (arm64)., at 2026-12-01T01:23:40Z
