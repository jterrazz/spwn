# launchctl

`launchctl`, on the Mac alone, for its user's jobs: `list`, and `bootout` of `gui/<number>/<label>` or `user/<number>/<label>`: a domain of another user is refused (1), a `gui` domain the session has none of, as one that came in over ssh, is refused (125), and a job its domain does not hold is no process (3). It reads the jobs it holds.

Runs on macos.

## Scenarios

- `launchctl list`: unattested on macos
- `launchctl bootout <target>`: attested on macos

## Cases

### list-of-none

a user whose domain holds no job lists the titles alone

Case file: `programs/launchctl/cases/list-of-none.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `launchctl list`, which answers exit 0.

Standard output:

```text
PID	Status	Label
```

Status:

- macos: pending, no real run attested it

### bootout-in-an-ssh-session-on-darwin

a session that came in over ssh has no graphical domain of its own to boot a job out of

Case file: `programs/launchctl/emulated/bootout-in-an-ssh-session-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Environment: `HOME=$WORKDIR`.
- Starts from the states `accounts` as `{"home":"/Users/admin","uid":502,"users":[]}`.
- Starts from the states `session` as `{"gui":false}`.

Run 1: `launchctl bootout gui/502/sh.spwn.proof.none`, which answers exit 125.

Standard error:

```text
Boot-out failed: 125: Domain does not support specified action
```

Status:

- macos: attested by runner `ab743d81` on macOS 26.6.2, at 2026-12-02T13:20:00Z

### bootout-of-another-user-on-darwin

a domain of another user is no one's to boot a job out of, whatever the job

Case file: `programs/launchctl/emulated/bootout-of-another-user-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Environment: `HOME=$WORKDIR`.
- Starts from the states `accounts` as `{"home":"/Users/admin","uid":502,"users":[]}`.

Run 1: `launchctl bootout gui/501/sh.spwn.proof.none`, which answers exit 1.

Standard error:

```text
Boot-out failed: 1: Operation not permitted
```

Status:

- macos: attested by runner `ab743d81` on macOS 26.6.2, at 2026-12-02T13:20:00Z

### bootout-of-none-in-the-user-domain-on-darwin

a job the user's own domain does not hold is no process to boot out, and the run exits 3

Case file: `programs/launchctl/emulated/bootout-of-none-in-the-user-domain-on-darwin.spec.yaml`

- Runs on macos, as a case of the Darwin kernel alone.
- Environment: `HOME=$WORKDIR`.
- Starts from the states `accounts` as `{"home":"/Users/admin","uid":502,"users":[]}`.

Run 1: `launchctl bootout user/502/sh.spwn.proof.none`, which answers exit 3.

Standard error:

```text
Boot-out failed: 3: No such process
```

Status:

- macos: attested by runner `ab743d81` on macOS 26.6.2, at 2026-12-02T13:20:00Z
