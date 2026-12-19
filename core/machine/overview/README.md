# overview

One read of everything a machine needs from its owner.

It is the example of the core using its own API: its page is an `extension.Page` like any other, drawn from blocks, and its call is bound like an extension's. What a machine needs is the needs brick's, `core/engine/findings`, read on this Mac and ranked there; the overview shows it, beside the line each page says of the machine. It keeps nothing and reaches nothing, so it has no gateway of its application and no `internal/infrastructure`: a layer a brick does not need is absent.

```sh
.artifacts/go/spwn overview read dev
```

## Read it in five minutes

1. `contract/overview.ts`: two calls, `overview.read` and `overview.brief`, and one need as the overview shows it: whether `needs fix` runs a call for it, and never the call.
2. `internal/application/overview.ts`: the needs of the machine as they were handed, then the line of every page, in the order given.
3. `internal/domain/line.ts`: the rule: a line that cannot be read still says one.
4. `internal/infrastructure/page/overview.ts`: the document of the Overview page, and of every machine at once, in the shape the desktop draws it: one notice per need in its tone, the button `Fix` only on a need this Mac fixes by a call, then the lines.
5. `contract/rows.ts`: one row per app and per check, the six states of an app, the two of a check, and the verdict, a count (`verdictOf`), which any brick that keeps rows counts by.
6. `internal/domain/item.ts`, `internal/application/check.ts` and `internal/application/reads/*.ts`: the rules. An app is judged from what the plugin brick knows of it; a check is read by the words its plugin names, or by the read this build holds under its name.
7. `internal/application/checks.ts`: one read of a machine, reads alone, run as the user.
8. `composition.ts`: the page, the calls, the key `checks` and the check `expected`, given as an `Extension`; and `judging`, the read of a machine's rows any other brick is handed.

## Owns

- The reading of a machine's needs and lines, and the page that shows it first.
- The calls `overview.read` and `overview.brief`: the second is the one line each page that has a `Brief` says of a machine, which the menu bar shows.

- The key `checks` of a Machinefile: the value each check is expected to read, by the check's name, merged by name over a file's chain. It plans no step, ever: a check is read and never set. A check no plugin of the Library gives, one two plugins give, one nothing reads, or a value its check never answers refuses the key. Nothing shadows a check: a name two plugins give is refused with both named. The words a machine runs to read one are this build's or a plugin's of the store the program carries (`@spwn/<name>`), never another source's, and no file replaces a read this build holds.
- The rows of a machine and their verdict (`contract/rows.ts`), the same to the window and to `--json`: one row per app the file names or Spwn installed, in one of six states (`present`, `absent`, `outdated`, `changed`, `extra`, `unknown`), then one per check the file expects, `as expected`, `needs a look`, or `unknown` when it could not be read. The verdict is a count: `In order`, `3 differ`, or `2 not read` when nothing differs and something was not read. `machinefile list` carries them; `judging` is the read any brick is handed, and given a check's name it reads that check alone, its row and its verdict, so a brick that keeps rows replaces that one and counts them by `verdictOf`.
- A Machinefile that sets `settings.firewall` also gets a check of the live firewall state. It runs `socketfilterfw --getglobalstate` as the user. A refusal gives `unknown` without asking for administrator access. The setting alone supplies the expected value.
- The reads of the Security and Identity checks the store's plugins declare with no `read` of their own (`internal/application/reads/*.ts`): `automatic-updates`, `pending-updates`, `remote-login`, `screen-lock`, `time-machine`, `ssh-key`, `disk-used`. `outdated` is a state no read gives yet: the newest version a manager names is the update lot's to read.
- The check `expected`, of the extension API: each check of the file that reads another value than expected is a need, with the sentence its plugin gives to bring it back.

## Never

- A rank or a count of the needs: they are the needs brick's.
- A write: every program a check runs is a read, run as the user, and no check is ever set, repaired or run as root.
- A repair done for the person: the button of a need asks `needs fix`, which refuses what this Mac did not read.

## What is a seed here

- One machine at a time: the home that reads every machine at once, with its tiles and its fleet, opens with the window.
