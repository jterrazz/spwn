# The engine beside the released Spwn writes only its own folders, and runs only reads

- Where: a throwaway macOS guest where `sudo` asks nothing (for dtrace), never a Mac a person uses: `measure.sh` refuses any host but a virtual Mac. Its account is not the story's: every path the engine is handed is a fake home in `/private/tmp`.
- Given: the program of the tree built for darwin with no seam of a proof, at its place in an app, `Spwn Next.app/Contents/Resources/bin/spwn-next`; a fake home holding `~/.ssh/config`, `~/.zshrc` and, at `~/.local/bin/station`, a released command line that writes its words down outside the home and lists one machine, `dev`, stopped. Stopped, so no login runs: a real `/usr/bin/ssh` reads the account's own `~/.ssh` whatever HOME says.
- Do: `zsh -l specs/acceptance/beside-today/measure.sh` from a clone of the tree. It lists the fake home, `/private/tmp`, the account's own folders (keychains, the security preferences, `~/.ssh`, `~/.local`, `~/.config`, `~/.cache`, `~/.zshrc`, `~/Library/LaunchAgents`, TCC's folder) and sudo's tickets; starts `measure.d` under dtrace; starts the engine as Spwn Next starts it, `internal engine`, its stdin a pipe the script holds, in `/`, with HOME, LANG and the PATH `/usr/bin:/bin:/usr/sbin:/sbin` alone; then
    1. for 30 minutes asks `engine beat 'This Mac'` and `engine beat dev` every 30 seconds, as the window's timer will;
    2. for 5 minutes asks every looking call of the Mac story of `__legacy__/go/app/specs/engine_test.go` (`lookingAtAMac`) once per 30 seconds;
    3. for 5 minutes asks `pages read machine/overview` every 2 seconds, as a page held open does;
    4. reads the engine's TCP sockets, kills it with `kill -9` while a page read is in flight, starts it again, asks its status and the page, and closes its stdin;
    5. lists everything again; `count.py` writes the summary, `~/beside-today/summary.txt`.
- Expect:
    1. Every file the engine and its children open to write, rename, remove, link, clone or change lies under the four `spwn-next` folders of the fake home, or is a root of them the home lacked (`~/.local/state`, `~/.local/share`, made 0700), a terminal, or the stand-in's own log; the listings of `/private/tmp`, of the account's own folders and of sudo's tickets move only by processes the trace does not follow.
    2. Every program they run is a read: the released command line, `df`, `du` of one folder, `pmset -g batt`, `date`, `printenv HOME`, `uname -s`, `sysctl -n`, `ioreg`, `netstat -ib`, `launchctl list`, `lsof` of the listeners. Never `sudo`, `security`, `osascript`, `tailscale` or `ssh`.
    3. The released command line runs at most once per beat and once per page read: its list is kept 2 seconds.
    4. The engine binds no TCP socket; it starts again over the socket it left when killed; no child of it outlives it; it ends within 5 seconds of its stdin closing.
- What it cannot see: a program found by name runs from the fixed PATH, which holds no `tart`, so "no tart" by name rests on the Go stories of `__legacy__/go/app/specs/engine_test.go`, whose recorders stand first on the PATH; what a daemon writes when the engine asks it over XPC (`cfprefsd`, `securityd`) is that daemon's process, which the trace does not follow; a path dtrace could not copy in is counted, not named.
- Attestation: what `summary.txt` counts, with the commit it ran, written below.

## Attested on 2026-12-01

By this script, in `tmp-desktop1-build` (macOS 26.6.2, 6 vCPU, NAT), at `55cfb5f97`; the binary's sha256 `9de0cd62…4bac`. Idle 30.1 minutes (120 beats), looking 5.1 minutes (10 periods of 16 calls), pages 5.0 minutes (145 reads), then the restart; every call answered exit 0.

| Program the engine ran                 | Idle | Looking | Pages | Restart |
| -------------------------------------- | ---- | ------- | ----- | ------- |
| `~/.local/bin/station` (the list)      | 60   | 10      | 145   | 3       |
| `/bin/df`                              | 30   | 35      | 145   | 2       |
| `/usr/bin/pmset`, `/bin/date`          | 0    | 20 each | 145   | 2       |
| `/usr/sbin/sysctl`                     | 90   | 15      | 0     | 0       |
| `/usr/bin/uname`                       | 30   | 15      | 0     | 0       |
| `/usr/sbin/ioreg`, `/usr/sbin/netstat` | 30   | 5       | 0     | 0       |
| `/usr/bin/du`                          | 0    | 20      | 0     | 0       |
| `/bin/launchctl`, `/usr/sbin/lsof`     | 0    | 10 each | 0     | 0       |
| `/usr/bin/printenv`                    | 0    | 10      | 0     | 0       |

Plus one list at the start. The list ran 120 times an hour idle (once per period of two beats), once per period of 16 looking calls, and once per page read (1,740 an hour); nothing else ran: no `sudo`, `security`, `osascript`, `tailscale`, `ssh` or `tart`.

1. Held. Written outside the engine's own folders: 0. The engine made `.local/state/spwn-next` (with `memory.db`, its journal, `-wal` and `-shm`, `engine.lock`, `logs/engine.log`, its two sockets) and `.local/share/spwn-next/vms`, and the roots `.local/state` and `.local/share` the home lacked; the station shim's shell opened `/dev/tty` and the stand-in's log. Ten paths dtrace could not copy in are counted, not named; the listings show no other move of the fake home. The account's `~/.cache/npm/_logs` and `~/.cache/station/sizes.json` moved every five minutes, by the guest's own `station guest` and an npm the trace does not follow, before the engine started as after; sudo's tickets are unchanged.
2. Held.
3. Held.
4. Held: no TCP socket at the start or before the kill; the engine started again over the socket it left; no child of it without an exit; it ended within 5 seconds of its stdin closing. It connected 35 times to `/var/run/mDNSResponder`, the system's resolver, and its clients 856 times to its own socket.
