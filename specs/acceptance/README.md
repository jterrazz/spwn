# acceptance

The built program on a real machine, story by story, before a release.

## Owns

- The stories that cross the whole program as a person meets it, on a real machine, and the gates that run them.
- `pending.txt`: every story written whose real run has not passed yet; a line leaves it when one does.

## Never

- Imports the code of the program: it runs the built binary and the application.
- Runs on a Mac or an account of the owner: the new engine's own guests live in its test account.
- Is run by the gate: a release waits for it.

## What is here

```text
specs/acceptance/
  <brick>/<story>.md     one story: where it runs, what is given, what is done, what is expected
  pending.txt            the stories no real run has passed yet
```

## Pending

Each case is owed on a real machine of the system it names, says exactly what that run attests, and stays here until its attestation has run there and passed.

### A link out named by a case variant of its name is never reached through

On macOS. A project holds `Out`, a link to a folder outside; `machinefile plan dev --file out/Machinefile`, and the door's `Read` and `Write` of `out/…`, `OUT/…` and `oUt/…`, are each refused as `system.link` or `system.no-folder`, and nothing outside is read or changed. A case-sensitive folder cannot fail it, so Linux proves nothing. Attestation: the case told by the built program in a project on the case-insensitive APFS volume of a throwaway macOS guest, its exit status and its output written beside this case.

### A Mac kept awake with its lid closed stays awake, and every end lets its lid sleep again

On a real MacBook, owed with the lid held through the port of root (`RootPort`, ADR-011), since holding the lid is `pmset -a disablesleep`, a run as root; until then `awake keep --lid` is refused as `awake.lid-needs-permission`. A throwaway macOS guest has no lid, so it proves nothing. Given Spwn Next open in a test account, the MacBook plugged in at more than 20 % and `pmset -g` reading `SleepDisabled 0`:

1. `spwn-next awake keep this-mac 30m --lid`, the lid closed for two minutes: `pmset -g` reads `SleepDisabled 1` while it holds, `pmset -g log` shows no `Sleep` entry for those minutes, and the keep-awake still holds when the lid opens.
2. The port of root holds the lid for that keep-awake alone, and runs nothing else as root.
3. `awake off`, the term reached, an end of the power (unplugged without `--battery`, 20 % or less) and Spwn Next quitting each set `SleepDisabled 0` again, the end remembered in the history `ends`.
4. A Spwn Next killed while it holds leaves no `SleepDisabled 1` past its next start.

Attestation: each step's `pmset -g` and `pmset -g log` lines, written beside this case.

### One plan with two admin steps asks the owner once, and gives the rights back at its end

On macOS, by hand, in a throwaway macOS guest with a logged-in session, never on the owner's Mac. The host's port of root, `RootPort` of `core/engine/system`, starts one child per plan, `internal root-plan`, which asks `sudo -A -v` once with a question that names every admin step and its exact command, runs each step behind `sudo -n --`, and ends with `sudo -k` (ADR-011). The stories on fakes prove that order; only a real sudo proves what it holds. Given the guest's user an administrator whose sudo asks a password, and a Machinefile whose two steps are admin steps:

1. `machinefile apply` asks exactly once, through the askpass the window draws, and the question names both steps and their commands before either runs.
2. Both steps run as root, in the plan's order, and the second asks nothing.
3. Right after the plan, `sudo -n true` from the same session fails: the ticket was given back. The same holds after a plan whose second step fails, after one interrupted by Ctrl-C, and after the child is killed with `kill -9` and the engine started again.
4. A refused question runs no step, and nothing is left: `sudo -n true` fails.
5. That the ticket is keyed to the child, not the engine: a `sudo -n true` run by the engine and one from another terminal during the plan both fail.
6. Whether Touch ID answers the question on a Mac whose owner enabled `pam_tid` for sudo, and that it does not elsewhere.

Attestation: each step's command, its exit status and the lines sudo wrote, written beside this case.

### An agent is reached only by the name its folder has

On macOS. A project holds `agents/Neo/agent.yaml`; `agents show neo` and `agents delete neo --yes` answer `agent.not-found`, the door's `List` and `Discard` of `agents/neo` answer `system.no-folder`, and `agents/Neo/agent.yaml` keeps its bytes. A case-sensitive folder cannot fail it, so Linux proves nothing. Attestation: the case told by the built program in a project on the case-insensitive APFS volume of a throwaway macOS guest, its exit status and its output written beside this case.

### The permissions of this Mac are Spwn Next's

What was tested is two reads and one chain. On 2026-11-30, in a throwaway macOS 26.6.2 guest (25G83), an app bundle whose main program starts a child, as Spwn Next starts its engine, was run from an ssh session. The child's two preflight reads, Accessibility and Screen Recording, were attributed by `tccd` to `com.apple.sshd-keygen-wrapper`, the top of that chain, and answered with that process's grants. So a read of those two run in a guest over `ssh` says the ssh session's consent, never an app's. Neither the program's own permissions nor a child that disclaims its parent was tested.

Owed, by hand, in a throwaway macOS guest with a logged-in session. Spwn Next is named there by the identifier its bundle declares in `app/desktop/native/tauri.conf.json`, `com.jterrazz.spwn.next`, which a test of `app/specs` holds to that file.

1. Spwn Next opened from the Finder or `open -a`, so that launchd starts it; `spwn-next permissions list`, then one `permissions ask` of each of its four rows.
2. `log show --predicate 'process == "tccd"' --info` over that minute names `com.jterrazz.spwn.next` as `responsible` for every read its engine makes. If it names the engine instead, the Permissions page says the engine's grants, and its sentence changes.
3. Each `permissions ask` opens System Settings on the pane its row names: `Privacy & Security, Local Network`, `General, Login Items`, `Notifications`, `Touch ID & Password`.
4. Each permission is given there by hand, and the run writes what it sees:
    - Local Network: Spwn Next is listed and switched on in `Privacy & Security, Local Network`, and its row of `permissions list` still reads `not-read`, with the reason that macOS says it to no app before it asks.
    - Open at login: Spwn Next is listed under `Open at Login` in `General, Login Items`, and its row reads `not-read`, with the reason that the window has told the engine nothing, while no window tells it; `granted` once one does.
    - Notifications: whether Spwn Next is listed in `Notifications`, which macOS does only once an app has asked and nothing of Spwn Next asks yet, and its row reads as Open at login's does.
    - Touch ID: a finger is enrolled in `Touch ID & Password`, and its row reads as Open at login's does.

## Not here yet

- The runner: each story is run by hand in the new engine's test account (the REAL lot), and no rule yet holds `pending.txt` to the stories.
