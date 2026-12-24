# A boot behind the Mac runs, leases an address, and stops

- Where: the test account of the new engine.
- Given: one stopped throwaway guest of the engine's own folder of guests.
- Do: boot it behind the Mac (`Boot`), then read its address behind the Mac, then stop it.
- Expect:
    1. The boot returns once `tart list --format json` shows the guest `"Running" : true`, and its `tart run` is still going.
    2. `tart ip <guest> --wait <seconds>` prints one address of the Mac's own network.
    3. The stop ends the run, and the list then shows it stopped; a stop is never said before.
    4. What `tart list --format json` prints, read with each object's members in order, is what the emulated `tart` of `packages/test/systems` answers for the same guests.
