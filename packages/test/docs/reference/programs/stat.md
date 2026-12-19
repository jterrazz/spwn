# stat

GNU `stat -c`, the mode of a path in octal, and its owner beside it when the state names one; it reads the owner and the mode of every path the state names one of.

Runs on ubuntu-24.04.

## Scenarios

- `stat -c %a <path>`: attested on ubuntu-24.04
- `stat -c %U:%a <path>`: attested on ubuntu-24.04

## Cases

### laid

a file and a folder the machine's user laid have the modes its umask 0002 leaves

Case file: `programs/stat/cases/laid.spec.yaml`

- Runs on ubuntu-24.04.
- Ground: `./__fixtures__/laid/`, which lays `notes/today.txt` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `stat -c %a notes/today.txt`, which answers exit 0.

Standard output:

```text
664
```

Run 2: `stat -c %a notes`, which answers exit 0.

Standard output:

```text
775
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, stat (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z

### missing

a path that is not there is said on stderr, and stat exits 1

Case file: `programs/stat/cases/missing.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `stat -c %a nope`, which answers exit 1.

Standard error:

```text
stat: cannot statx 'nope': No such file or directory
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, stat (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z

### owned-by-root

the accounts file is root's, readable by all and written by root alone

Case file: `programs/stat/cases/owned-by-root.spec.yaml`

- Runs on ubuntu-24.04.
- Environment: `HOME=$WORKDIR`.

Run 1: `stat -c %U:%a /etc/passwd`, which answers exit 0.

Standard output:

```text
root:644
```

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, stat (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z
