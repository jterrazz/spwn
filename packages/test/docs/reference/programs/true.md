# true

`true` with no word, the run that says a machine answers: it prints nothing and exits 0. It reads nothing of a machine.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `true`: attested on ubuntu-24.04, attested on macos

## Cases

### answers

true with no word prints nothing and exits 0

Case file: `programs/true/cases/answers.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `true`, which answers exit 0.

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, true (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, at 2026-12-02T10:31:09Z
