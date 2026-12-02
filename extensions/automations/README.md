# automations

See what a machine runs with no window, and remove what should not.

An automation is a job a machine's job manager starts by itself: on a Mac, a job `launchd` holds for its user. The list reads `launchctl list`, judges each job, and says the failing jobs first, then the orphans, whose program is gone, then Spwn's own, the known apps' and the unknown; without `--all`, only the failing and the orphans are said whole, the other groups folded to their count. A removal, its label typed again first, takes one job of the user out of the user's own domain and removes its file, a plain file of one name right in `~/Library/LaunchAgents`, through the one door of files. A job of every user, of the whole system, or whose file is a link or not there is refused with the commands to type: Spwn never runs sudo for it.

```sh
.artifacts/go/spwn automations list this-mac --all
.artifacts/go/spwn automations remove this-mac com.example.sync --confirm com.example.sync
```

## Read it in five minutes

1. `extension.go`: the declaration: two calls, the page, and the one folder of the home it reaches.
2. `contract/automations.go`: the calls, their documents, each way they fail and its repair.
3. `internal/domain/automations.go`: the rules, pure: a job read from `launchctl list`, its group and its order, Spwn's own by its label, the apps Spwn knows, the program a job's file runs, and the file of a job, one plain name that never climbs.
4. `internal/application/automations.go`: one use case per call. A list reads each job's file through the door and asks whether its program is installed; a removal reads the file through the door, runs `launchctl bootout gui/<uid>/<label>`, then removes the file through the door as it was read.
5. `page/automations.go`: the presenter, which folds what `automations.list` answered into one table, each job but Spwn's own with its removal, the folded groups beside it.
6. `__legacy__/go/extensions/automations/specs/automations_test.go`: the conformance suite of the API, then every declared outcome, on the fake Mac of `__legacy__/go/specs/systems` and a real home behind the door.

`extension.yaml` and `skill/SKILL.md` are generated from the value by `make skeleton-generate`.

## Owns

- The jobs a machine's job manager holds for its user, as it lists them, each in its group: failing, orphan, Spwn's own, known, or unknown.
- The removal of one job of the user: taken out of the user's domain, then its file removed from `~/Library/LaunchAgents`.
- The calls `automations.list`, `automations.remove`, and every error code that starts with `automations.`.
- The page `automations`.

## Never

- Reaching root: it declares no grant of root, and a job of the whole system or of every user is refused with the lines its administrator types.
- Removing Spwn's own job, which Spwn starts and ends itself.
- Removing a job the released Spwn owns on the machine, its engine's among them, which the engine hands through `Machine.Released()`: it is listed as Spwn's own, failing or not, never offered for removal, and refused as `automations.released` before anything runs.
- Removing anything before the owner typed the label again, or a job its user's domain does not list.
- Reading or removing a file outside `~/Library/LaunchAgents`, through a link, or by a name that climbs.

## What is a seed here

- Only a Mac's jobs are read; a machine whose shell has no `launchctl` is refused.
- Only the Mac the engine runs on has a door to its files: a job of a guest is listed, never judged an orphan, and its removal is refused with `system.no-door`.
- The apps Spwn knows are a short list of label prefixes, the ones the owner's Macs were seen to carry.
