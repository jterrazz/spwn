# A Mac kept awake with its lid closed asks its owner once, stays awake, and every end lets its lid sleep again

- Where: a real MacBook, in a test account whose user is an administrator; never the owner's account. A throwaway macOS guest has no lid, so it proves nothing.
- Owed once this Mac's port of root (`RootPort`, ADR-011) has a face that asks: until a face draws the question, `awake keep --lid` is refused there as `system.root-refused` before anything runs.
- Given: Spwn Next open, the MacBook plugged in at more than 20 %, `pmset -g` reading `SleepDisabled 0`.
- Do: run `spwn-next awake keep this-mac 30m --lid`; close the lid for two minutes, then open it; then `spwn-next awake off this-mac`.
- Expect:
    1. The keep-awake asks exactly once, through the askpass the window draws, a question that names both admin steps and their commands before either runs: "keep the Mac awake with its lid closed (pmset -a disablesleep 1); let the Mac sleep again when its lid closes (pmset -a disablesleep 0)". A refused question holds nothing and leaves the keep-awake that held as it was.
    2. While it holds, `pmset -g` reads `SleepDisabled 1`, `pmset -g log` shows no `Sleep` entry for the two minutes, and the keep-awake still holds when the lid opens. The child `internal root-plan` holds the rights for this plan alone, and runs nothing else as root.
    3. `awake off`, the term reached, an end of the power (unplugged without `--battery`, 20 % or less) and Spwn Next quitting each set `SleepDisabled 0` again with no second question, and `sudo -n true` fails right after: the rights were given back.
    4. The same after a keep-awake of `4h`, past sudo's own ticket of five minutes: what that run says decides whether the plan holds its ticket for the whole term.
    5. A Spwn Next killed while it holds leaves no `SleepDisabled 1` past its next start.
- Then: each step's `pmset -g` and `pmset -g log` lines, and what sudo wrote, beside this case; `SleepDisabled 0` set again by hand if any step failed.
