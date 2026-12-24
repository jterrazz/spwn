# brew

`brew list --cask`, the read of the store's `cask` methods, as far as a case has said what it answers: the casks the state holds, one a line in order, and nothing for none. An install is refused: no case runs one. What it reads of a machine is those casks.

Runs on macos.

## Scenarios

- `brew list --cask`: attested on macos

## Cases

### list-of-none

a Mac whose Homebrew holds no cask lists none, prints nothing and exits 0

Case file: `programs/brew/cases/list-of-none.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `brew list --cask`, which answers exit 0.

Status:

- macos: attested by runner `a896dda8` on macOS 26.6.2, at 2026-12-23T23:40:56Z
