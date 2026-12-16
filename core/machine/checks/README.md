# checks

The last checks of each machine, read on demand.

## Owns

- `checks run --on dev` reads the checks the machine expects. Add `--only filevault` to read one. A name the file does not expect refuses with `checks.no-check`.
- `checks list` reads the last results on this device. The fleet time dates the listing. Each machine's time dates its last run. The map `observed` dates each row by its item name, in UTC. No machine time and no rows means no observation.
- The refillable store `checks.last`, keyed by machine creation. A full run replaces the file's observations. A single check replaces its row and drops observations that no longer match the effective expectations. Changing the followed file hides the previous file's results.

A listing resolves inherited `checks` and `settings.firewall` without executing any check. It counts only rows whose expected values still match. If it cannot resolve the file, it shows no observations for that machine.

## Never

- A write to the machine, an administrator step or a check during a listing.
- A second definition of a row or verdict. The overview reads and judges the checks.
