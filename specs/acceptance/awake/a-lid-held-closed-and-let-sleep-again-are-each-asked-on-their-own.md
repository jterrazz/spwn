# A Mac kept awake with its lid closed asks its owner to hold the lid, stays awake, and every end asks again to let its lid sleep

- Where: a real MacBook, in a test account whose user is an administrator; never the owner's account. A throwaway macOS guest has no lid, so it proves nothing.
- Owed once this Mac's port of root (`RootPort`, ADR-011) has a face that asks: until a face draws the question, `awake keep --lid` is refused there as `system.root-refused` before anything runs.
- Given: Spwn Next open, the MacBook plugged in at more than 20 %, `pmset -g` reading `SleepDisabled 0`.
- Do: run `spwn-next awake keep this-mac 30m --lid`; close the lid for two minutes, then open it; then `spwn-next awake off this-mac`.
- Expect:
    1. The keep-awake asks once, through the askpass the window draws, a question that names its one admin step and its command before it runs: "keep the Mac awake with its lid closed (pmset -a disablesleep 1)". The rights are given back at once: `sudo -n true` fails right after. A refused question holds nothing and leaves the keep-awake that held as it was.
    2. While it holds, `pmset -g` reads `SleepDisabled 1`, `pmset -g log` shows no `Sleep` entry for the two minutes, and the keep-awake still holds when the lid opens. No child `internal root-plan` runs while it holds.
    3. `awake off`, the term reached, an end of the power (unplugged without `--battery`, 20 % or less) and Spwn Next quitting each ask a second question of their own, "let the Mac sleep again when its lid closes (pmset -a disablesleep 0)", then set `SleepDisabled 0` again, and `sudo -n true` fails right after: the rights were given back.
    4. The same after a keep-awake of `4h`, past sudo's own ticket of five minutes: the second question is asked as in 3, and no step relies on a ticket left from the first.
    5. A second `awake keep this-mac 1h --lid` while the first holds lets the first go, its lid let sleep again by its own question, before it asks its own: neither waits on the other. Its question refused, nothing holds the Mac, and the refusal says the first was let go.
    6. A Spwn Next killed while it holds leaves no `SleepDisabled 1` past its next start, which asks the second question once.
- Then: each step's `pmset -g` and `pmset -g log` lines, and what sudo wrote, beside this case; `SleepDisabled 0` set again by hand if any step failed.
