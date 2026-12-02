# caffeinate

`caffeinate -i -t`, on the Mac alone: the Mac kept from sleeping when idle for that many seconds, which the real program holds while it runs and lets go when it exits; with `-w`, it exits too once the process of that number has ended, however it ended, so a hold never outlives the process it watches. It prints nothing. A term or a process that is no whole number above zero is unproven. It reads nothing of a machine.

Runs on macos.

## Claims

- `caffeinate -i -t <seconds>`: attested on macos
- `caffeinate -i -w <process> -t <seconds>`: attested on macos

## Cases

### one-second-watching-a-process

the Mac is kept from sleeping for one second while process 1 lives, and nothing is printed

Case file: `programs/caffeinate/cases/one-second-watching-a-process.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `caffeinate -i -w 1 -t 1`, which answers exit 0.

Status:

- macos: attested by runner `0d777542` on macOS 26.6.2, , at 2026-12-02T10:31:09Z

### one-second

the Mac is kept from sleeping when idle for one second, and nothing is printed

Case file: `programs/caffeinate/cases/one-second.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `caffeinate -i -t 1`, which answers exit 0.

Status:

- macos: attested by runner `0d777542` on macOS 26.6.2, , at 2026-12-02T10:31:09Z
