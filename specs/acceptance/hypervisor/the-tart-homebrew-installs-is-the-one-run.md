# The tart Homebrew installs is the one run, and the released Spwn's script never is

- Where: the test account of the new engine, never an account of the owner; `tart` installed by `brew install cirruslabs/cli/tart`, and the released Spwn's `tart-launcher` script at `~/.local/bin/tart`, first on the PATH Spwn Next is opened with.
- Given: a listing, with sizes and dates, of the folder of machines the script forces as its TART_HOME; Spwn Next open.
- Do: `spwn-next quit --stop-machines --yes`.
- Expect:
    1. The quit answers, with no `hypervisor.tart-untrusted`: the file `/opt/homebrew/bin/tart` leads to is a Mach-O program, not a script. HYPOTHESIS 2026-11-30: Homebrew's formula may install its tart command as a script that runs `tart.app`; read `head -c 2` of the file `/opt/homebrew/bin/tart` resolves to.
    2. `ps -o args=` of each `tart` process the engine started names that file by its absolute path, and none is the script.
    3. The listing of the script's folder of machines after is the listing before, byte for byte.
