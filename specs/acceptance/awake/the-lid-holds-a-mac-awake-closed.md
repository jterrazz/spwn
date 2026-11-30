# A Mac kept awake with its lid closed stays awake, and every end lets its lid sleep again

- Where: a real MacBook, in the test account of the new engine, never an account of the owner; the privileged helper that holds the lid installed, since the engine never runs sudo. A throwaway macOS guest has no lid, so it cannot run this story.
- Given: Spwn Next open in that account; the MacBook plugged in, at more than 20 %; `pmset -g` reading `SleepDisabled 0`.
- Do: run `spwn-next awake keep this-mac 30m --lid`; close the lid for two minutes, then open it. Run `spwn-next awake off this-mac`. Run it again with `--lid --battery`, unplug the MacBook, close the lid for two minutes; then quit Spwn Next with the keep-awake still held.
- Expect:
    1. The helper attests that it holds the lid for this Mac's keep-awake alone: `pmset -g` reads `SleepDisabled 1` while it holds, and the helper runs nothing else as root.
    2. Lid closed, the Mac does not sleep: `pmset -g log` shows no `Sleep` entry for those two minutes, and the keep-awake still holds when the lid opens.
    3. `awake off`, the term reached, an end of the power (unplugged without `--battery`, 20 % or less) and Spwn Next quitting each set `SleepDisabled 0` again, and the end is remembered in the history `ends`.
    4. A Spwn Next that stopped without its end (killed) leaves no `SleepDisabled 1` past its next start.
- Then: `pmset -g` reads `SleepDisabled 0`; plug the MacBook in; quit Spwn Next.
