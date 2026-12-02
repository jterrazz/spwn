# pmset

`pmset -g batt`, on the Mac alone: where the Mac draws its power from, and, for a Mac with a battery, the battery's charge on a line of its own. What it reads of a machine is its power.

Runs on macos.

## Scenarios

- `pmset -g batt`: attested on macos

## Cases

### on-ac-with-no-battery

a Mac with no battery draws from its power adapter, and says no battery line

Case file: `programs/pmset/cases/on-ac-with-no-battery.spec.yaml`

- Runs on macos.
- Environment: `HOME=$WORKDIR`.

Run 1: `pmset -g batt`, which answers exit 0.

Standard output:

```text
Now drawing from 'AC Power'
```

Status:

- macos: attested by runner `0d777542` on macOS 26.6.2, at 2026-12-02T10:31:09Z
