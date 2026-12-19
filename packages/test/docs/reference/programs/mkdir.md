# mkdir

`mkdir -p`, as far as a case has said what it answers: a folder named by its path from the working directory, which is the home, is made with every folder above it, whether or not it was there, and nothing is printed. It reads nothing of a machine.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `mkdir -p <path>`: attested on ubuntu-24.04, attested on macos

## Cases

### parents

a folder is made with its parents, and making it again prints nothing and exits 0

Case file: `programs/mkdir/cases/parents.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `mkdir -p .config/git`, which answers exit 0.

Run 2: `mkdir -p .config/git`, which answers exit 0.

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, mkdir (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, at 2026-12-02T10:31:09Z
