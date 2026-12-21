# No keep-awake of This Mac outlives the engine that holds it

- Where: a throwaway macOS guest with a logged-in session, or the test account of the new engine (the REAL lot), never an account of the owner; on a Linux bench no machine is a Mac, and Awake holds nothing there, since a virtual machine follows its Mac (`awake.follows-its-mac`).
- Given: the engine open in a home of its own, its stdin held by the shell that started it; `awake keep 4h --on "This Mac" --json` answered with a keep-awake of 14400 seconds.
- Do: read the process of the hold, `pgrep -x caffeinate`, and its words; then, once, close the engine's stdin; and once, from the same start, send the engine `SIGTERM`, as Spwn Next does at quit.
- Expect:
    1. The hold is `caffeinate -i -w <the engine's process> -t 14400`, one process.
    2. After the engine's stdin is closed, the engine ends with exit 0, and the hold is gone within two seconds.
    3. After `SIGTERM`, the engine is gone within two seconds, and so is the hold.
- Attestation: each command, its exit status and its output, written beside this case.

## Attested on 2026-12-21

Spwn Next built from `dfbf8c510a`, macOS 26.6.2 (25G83), arm64, logged-in
test user in a disposable guest. The app was closed. Each run started
`~/Applications/Spwn Next.app/Contents/Resources/bin/spwn-engine internal engine`
in `/` with a fresh stdin pipe. The times below use a monotonic clock from
closing that pipe or sending the signal through the final process check.

The CLI takes the machine after `--on`. The old positional spelling
`awake keep "This Mac" 4h --json` returned `awake.out-of-bounds` (exit 2)
because it parsed both arguments as the duration. Both runs below used
the same Mac and the full four hours.

```text
pgrep -x spwn-engine                              exit 1, no output
pgrep -x caffeinate                               exit 1, no output

Engine 13213
spwn-next awake keep 4h --on "This Mac" --json    exit 0
{"data":{"machine":"This Mac","battery":false,"percent":0,"on-battery":false,"kept":{"for":14400,"left":14400,"battery":false,"lid":false}},"citation":null,"machine":"This Mac"}
pgrep -x caffeinate                               exit 0, 13222
ps -p 13222 -o args=                              exit 0, /usr/bin/caffeinate -i -w 13213 -t 14400
Closed stdin                                      engine exit 0 after 0.041 s
pgrep -x caffeinate                               exit 1, no output after 0.092 s

Engine 13227
spwn-next awake keep 4h --on "This Mac" --json    exit 0
{"data":{"machine":"This Mac","battery":false,"percent":0,"on-battery":false,"kept":{"for":14400,"left":14400,"battery":false,"lid":false}},"citation":null,"machine":"This Mac"}
pgrep -x caffeinate                               exit 0, 13236
ps -p 13236 -o args=                              exit 0, /usr/bin/caffeinate -i -w 13227 -t 14400
Sent SIGTERM to 13227                             engine exit 0 after 0.021 s
pgrep -x caffeinate                               exit 1, no output after 0.088 s
```
