# A bridged guest is addressed by the resolver of the neighbour table

- Where: the test account of the new engine, a locked throwaway macOS guest.
- Given: the guest booted bridged by the sequence.
- Do: `tart ip <guest> --wait 60`, then `tart ip <guest> --wait 60 --resolver arp`, each told the engine's own folder of guests.
- Expect: the second prints the guest's address on the house's network. HYPOTHESIS 2026-11-29 (S4-01): the first prints none; this case settles it, and the adapter asks the second for a bridged guest either way.
