# No keep-awake of This Mac outlives the engine that holds it

- Where: a throwaway macOS guest with a logged-in session, or the test account of the new engine (the REAL lot), never an account of the owner; on a Linux bench no machine is a Mac, and Awake holds nothing there, since a virtual machine follows its Mac (`awake.follows-its-mac`).
- Given: the engine open in a home of its own, its stdin held by the shell that started it; `awake keep "This Mac" 4h --json` answered with a keep-awake of 14400 seconds.
- Do: read the process of the hold, `pgrep -x caffeinate`, and its words; then, once, close the engine's stdin; and once, from the same start, send the engine `SIGTERM`, as Spwn Next does at quit.
- Expect:
    1. The hold is `caffeinate -i -w <the engine's process> -t 14400`, one process.
    2. After the engine's stdin is closed, the engine ends with exit 0, and the hold is gone within two seconds.
    3. After `SIGTERM`, the engine is gone within two seconds, and so is the hold.
- Attestation: each command, its exit status and its output, written beside this case.
