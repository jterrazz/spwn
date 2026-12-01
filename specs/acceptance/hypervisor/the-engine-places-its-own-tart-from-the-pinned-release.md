# The engine places its own tart from the release it pins, and nothing else

- Where: the test account of the new engine, never an account of the owner, with a configuration that composes the hypervisor (`machines.hypervisor: tart`), the owner's marker `~/.config/spwn-next/own-machines` made in that account, no released Spwn's engine answering, and nothing at `~/.local/share/spwn-next/tart`.
- Given: `ls -la ~/.local/share/spwn-next`; the listing of the folder of machines the released Spwn's script forces as its TART_HOME; Spwn Next not open.
- Do: open Spwn Next, then a call of the engine that lists its own machines.
- Expect:
    1. `~/.local/share/spwn-next/tart/tart.app/Contents/MacOS/tart` is there, a Mach-O program owned by the test account, mode `755` or narrower, and `tart --version` run by that path prints `2.42.0`. HYPOTHESIS 2026-11-30: the release's archive holds only plain files and folders, no link, so the door unpacks it; settled by this case, and if it holds a link the placement refuses with `hypervisor.tart-unplaced` and nothing lands.
    2. `codesign --verify --deep` of the placed `tart.app` succeeds, and the engine's first `tart list` answers with no prompt.
    3. The listing of the script's folder of machines after is the listing before, byte for byte.
    4. Opened again with the archive's address answering other bytes (a proxy of the test account): `hypervisor.tart-unplaced`, and nothing at `~/.local/share/spwn-next/tart`.
