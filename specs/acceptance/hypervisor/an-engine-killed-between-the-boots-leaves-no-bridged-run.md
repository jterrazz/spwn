# An engine killed between the two boots leaves no bridged run

- Where: the test account of the new engine.
- Given: a throwaway macOS guest asked onto the network, its start in progress, its first boot behind the Mac running.
- Do: `kill -KILL` the engine's process before the second boot; open Spwn Next again.
- Expect:
    1. No `tart run --net-bridged` is started by either engine.
    2. The new engine, before it serves a call, reads the guest's lockdown again or stops it; a guest stopped is shown with its cause.
