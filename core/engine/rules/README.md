# rules

The rules the owner enables and the local hour for upkeep.

## Owns

- The six switches in `contract/rules.ts` start off. The memory keeps each choice under its rule id and the fleet default under `fleet`. A reset preserves both. The initial local time is 03:00. The Journal supplies the last runs.

- The engine checks each active machine during the first five minutes starting at the local hour. An inherited or direct `update-at` wins and `never` cancels the night. A claim in `rules.nights` prevents a second run for the same creation, rule and local date across restarts. A reset empties these claims. The existing Machinefile job keeps its own schedule.
- The difference check reads the same rows as `machinefile list` whenever needs are read. Only an observed mismatch raises a need. Security upkeep uses DNF’s security filter or unattended APT with explicitly security-only origins. It requests no extra privileges. A manager that refuses the current user fails the run.
- Host cleanup needs the engine turn and image store together. An incomplete inventory stops cleanup. Only completed throwaway machines stopped for the check and created more than 24 hours ago qualify. Only fetched system images held locally and absent from all machine records qualify on Sunday.
- Disk admission compares requested GiB with the host volume’s available space and total size. The account rule applies at grant and delivery, including an earlier grant.
- The latest UTC day of lines for a rule supplies the count of evaluations and failures. Each evaluation represents one target, including the host for a cleanup pass. Repeated admissions count separately. No automatic retry runs.

## Never

- A caller cannot name its own behavior. Only local calls change the switches or the hour. Turning off a rule requires a yes.
