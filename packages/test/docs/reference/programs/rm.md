# rm

`rm -f`, a file named from the home removed in silence; a file that is not there is refused.

Runs on ubuntu-24.04 and macos.

## Scenarios

- `rm -f <path>`: attested on ubuntu-24.04, attested on macos

## Cases

### force

a file removed with force prints nothing and exits 0

Case file: `programs/rm/cases/force.spec.yaml`

- Runs on ubuntu-24.04 and macos.
- Ground: `./__fixtures__/held/`, which lays `notes.txt` as the home.
- Environment: `HOME=$WORKDIR`.

Run 1: `rm -f notes.txt`, which answers exit 0.

Status:

- ubuntu-24.04: attested by runner `b11a4a97` on Ubuntu 24.04.5 LTS, rm (GNU coreutils) 9.4, at 2026-12-01T01:23:40Z
- macos: attested by runner `0d777542` on macOS 26.6.2, at 2026-12-02T10:31:09Z
