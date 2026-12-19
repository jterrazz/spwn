# rules

The rules the owner enables and the local hour for upkeep.

## Owns

- The six switches in `contract/rules.ts` start off. The memory keeps each choice under its rule id and the fleet default under `fleet`. A reset preserves both. The initial local time is 03:00. The Journal supplies the last runs.
- Upgrades preserve the switches. A Machinefile can schedule a night but gives no permission to delete. Only `old-benches` and `images` carry a caveat in `rules.list` and require `--yes` to enable. Without it the engine shows the risk and the exact command before any switch changes.

- The engine checks each active machine during the first five minutes starting at the local hour. An inherited or direct `update-at` wins and `never` cancels the night. Only an absent or null override falls back. An invalid override stops the beat before a claim. A window crossing midnight belongs to the scheduled date. A failed journal write reports the rule without exposing the cause or repeating the work. An atomic claim in `rules.nights` remembers the latest scheduled local date for each creation and rule. Reopening or correcting the clock to that date or earlier defers work until a later date. A reset empties these claims. The existing Machinefile job keeps its own schedule.
- The difference check reads the same rows as `machinefile list` whenever needs are read. Only an observed mismatch raises a need. Security upkeep uses DNF’s security filter or unattended APT with explicitly security-only origins. It requests no extra privileges. A manager that refuses the current user fails the run.
- Host cleanup needs the engine turn and image store together. An incomplete inventory stops cleanup. Only a unique, explicitly stopped local guest with a matching completed throwaway record qualifies. The host reads the machine records, local guests and all image claims again before deletion. Even an unfinished image claim excludes that name. A missing, ambiguous or mismatched guest retires the completion evidence on its record. Removal retires the evidence before touching the guest, so a replacement cannot inherit permission through an interrupted deletion. Only a new completed creation supplies new evidence. Both the UTC completion age and the observed monotonic interval must exceed 24 hours. A restart starts that interval over on first inspection. Older records without completion evidence stay until manual cleanup. Only fetched system images held locally and absent from all machine records qualify on Sunday.
- At completion or successful fetch, the engine writes a random marker beside the guest configuration and records its digest with the device and inode of the guest folder and disk. Automatic deletion requires a unique stopped guest with this identity at inspection and again immediately before removal. A missing or mismatched identity leaves the guest for manual review and reports the failed rule. A file system can reuse an inode and a replacement disk can match the record. Removal first withdraws permission from the record so an interruption cannot authorize a later deletion. Older records gain no identity on migration.
- Disk admission compares requested GiB with the host volume’s available space and total size. The account rule applies at grant and delivery, including an earlier grant.
- The latest UTC day of lines for a rule supplies the count of evaluations and failures. Each evaluation represents one target, including the host for a cleanup pass. Repeated admissions count separately. No automatic retry runs.

## Never

- A caller cannot name its own behavior. Only local calls change the switches or the hour. Turning off a rule requires a yes.
