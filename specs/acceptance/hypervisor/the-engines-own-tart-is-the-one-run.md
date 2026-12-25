# The engine's own tart is the one run, and neither the installed Spwn 0.1.0's script nor Homebrew's tart ever is

- Where: the test account of the new engine, never an account of the owner, once the hypervisor is composed there; the engine's own `tart` placed by its installer at `~/.local/share/spwn-next/tart/tart.app/Contents/MacOS/tart`, a `tart` of Homebrew at `/opt/homebrew/bin/tart`, and the installed Spwn 0.1.0's `tart-launcher` script at `~/.local/bin/tart`, first on the PATH Spwn Next is opened with.
- Given: a listing, with sizes and dates, of the folder of machines the script forces as its TART_HOME; `stat -f '%Su %Lp'` of the engine's own `tart` and of its folder; Spwn Next open.
- Do: a call of the engine that lists its own guests.
- Expect:
    1. The call answers, with no `hypervisor.tart-untrusted`: the engine's own `tart` is a Mach-O program, not a script, owned by the test account, mode `755` or narrower. HYPOTHESIS 2026-11-30: the `tart.app` the installer places keeps its program at `Contents/MacOS/tart`, as the installed Spwn 0.1.0's own copy in its own folder of data does; read `ls` of that folder in the bundle the installer takes.
    2. `ps -o args=` of each `tart` process the engine started names the engine's own file by its absolute path, and none is the script or Homebrew's.
    3. The listing of the script's folder of machines after is the listing before, byte for byte.
    4. The engine's own `tart` moved aside and another program put in its place while Spwn Next is open: the next call refuses with `hypervisor.tart-untrusted`, and no `tart` process is started.
