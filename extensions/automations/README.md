# automations

See what a machine runs with no window, and remove what should not.

An automation is a job a machine's job manager starts by itself: on a Mac, a job `launchd` holds for its user. The list reads `launchctl list` alone and says the failing jobs first, then Spwn's own, then the rest; a removal, asked yes first, takes one job of the user out of the user's own domain and deletes its file. A job of the whole system is refused with the command its administrator types: Spwn never runs sudo for it.

```sh
.artifacts/go/spwn automations list this-mac
.artifacts/go/spwn automations remove this-mac com.example.sync --yes
```

## Read it in five minutes

1. `extension.go`: the declaration: two calls and the page.
2. `contract/automations.go`: the calls, their documents, each way they fail and its repair.
3. `internal/domain/automations.go`: the rules, pure: a job read from `launchctl list`, its group and its order, Spwn's own by its label, and the file of a job, a path from the home that never climbs.
4. `internal/application/automations.go`: one use case per call. A removal runs `launchctl bootout gui/<uid>/<label>`, then `rm -f Library/LaunchAgents/<label>.plist` from the home a command starts in.
5. `page/automations.go`: the presenter, which folds what `automations.list` answered into one table of the machine's jobs, each but Spwn's own with its removal.
6. `specs/automations_test.go`: the conformance suite of the API, then every declared outcome, on the fake Mac of `specs/systems`.

`extension.yaml` and `skill/SKILL.md` are generated from the value by `make skeleton-generate`.

## Owns

- The jobs a machine's job manager holds for its user, as it lists them, each in its group: failing, Spwn's own, or other.
- The removal of one job of the user: taken out of the user's domain, then its file deleted from `Library/LaunchAgents`.
- The calls `automations.list`, `automations.remove`, and every error code that starts with `automations.`.
- The page `automations`.

## Never

- Reaching root: it declares no grant of root, and a job of the whole system is refused with the line its administrator types.
- Removing Spwn's own job, which Spwn starts and ends itself.
- Removing anything before the owner said yes, or a job its user's domain does not list.
- Deleting a file by a path that is absolute or climbs out of `Library/LaunchAgents`.

## What is a seed here

- Only a Mac's jobs are read; a machine whose shell has no `launchctl` is refused.
- The groups are failing, Spwn's own and the rest: no orphan (its program gone) and no known app is told yet, since `launchctl list` does not say the program a job runs; `--all` is owed.
