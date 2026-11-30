# A start onto the network boots twice, the first behind the Mac

- Where: the test account of the new engine on the Mac mini, never an account of the owner, never the MacBook.
- Given: Spwn Next open; one throwaway macOS guest made from it, asked onto the network, never started.
- Do: start it from Spwn Next.
- Expect:
    1. `tart list --format json`, told the engine's own folder of guests, shows it running while `ifconfig bridge100` holds its address behind the Mac.
    2. The lockdown runs on that run, and its marker is read back there.
    3. The run ends; a second `tart run --no-graphics --net-bridged <interface> <guest>` starts, `<interface>` the one `route -n get default` names.
    4. The guest answers on the house's network only after that second boot.
- Then: delete the guest.
