# The engine beside the released Spwn writes only its own folders, and runs only reads

- Where: a throwaway macOS guest where `sudo` asks nothing (for dtrace), never a Mac a person uses: `measure.sh` refuses any host but a virtual Mac. Its account is not the story's: every path the engine is handed is a fake home in `/private/tmp`.
- Given: the program of the tree built for darwin with no seam of a proof, at its place in an app, `Spwn Next.app/Contents/Resources/bin/spwn-next`; a fake home holding `~/.ssh/config`, `~/.zshrc` and, at `~/.local/bin/station`, a released command line that writes its words down outside the home and lists one machine, `dev`, stopped. Stopped, so no login runs: a real `/usr/bin/ssh` reads the account's own `~/.ssh` whatever HOME says.
- Do: `zsh -l specs/acceptance/beside-today/measure.sh` from a clone of the tree. It lists the fake home, `/private/tmp` and the account's own folders (keychains, the security preferences, `~/.ssh`, `~/.local`, `~/.config`, `~/.cache`, `~/.zshrc`, `~/Library/LaunchAgents`, TCC's folder); starts `measure.d` under dtrace; starts the engine as Spwn Next starts it, `internal engine`, its stdin a pipe the script holds, in `/`, with HOME, LANG and the PATH `/usr/bin:/bin:/usr/sbin:/sbin` alone; for 30 minutes asks `engine beat 'This Mac'` and `engine beat dev` every 30 seconds, as the window's timer will; then for 5 minutes asks `pages read machine/overview` every 2 seconds, as a page held open does; reads the engine's TCP sockets; closes the pipe; and lists everything again. Its summary is `~/beside-today/summary.txt`.
- Expect:
    1. Every file the engine and its children open to write, rename, remove or make lies under the four `spwn-next` folders of the fake home, or is a root of them the home lacked (`~/.local/state`, `~/.local/share`, made 0700), or a terminal; the listings of `/private/tmp` and of the account's own folders move only by processes the trace does not follow.
    2. Every program they run is a read, but one: the released command line, `df`, `pmset -g batt`, `date`, `uname -s`, `sysctl -n`, `ioreg`, `netstat -ib`; and, once at the start, `/usr/bin/sudo -k`, which gives back a ticket a killed child of a plan may have left (ADR-011). Never `tart`, `security`, `osascript`, `launchctl` but `list`, `tailscale`, `ssh`.
    3. The released command line runs at most once per beat and once per page read: its list is kept 2 seconds.
    4. The engine binds no TCP socket, and ends within 5 seconds of its stdin closing.
- Attestation: what `summary.txt` counts, with the commit it ran, written below.

## Attested on 2026-12-01

In `tmp-desktop1-build` (macOS 26.6.2, 6 vCPU, NAT), at `1006c5dad`, by the run this script was drawn from (the same steps, the same trace, its summary counted by a script of the run's own); the binary's sha256 `16da62a6…0b45`. Idle 30.1 minutes (60 periods, 120 beats, all exit 0), then 5.0 minutes of 145 page reads (all exit 0).

| Program the engine ran                                   | Idle, 30.1 min                                 | Pages, 5.0 min                          |
| -------------------------------------------------------- | ---------------------------------------------- | --------------------------------------- |
| `~/.local/bin/station machines --this-mac --json`        | 60 (120 an hour: once per period of two beats) | 145 (1,734 an hour: once per page read) |
| `/bin/df`                                                | 30                                             | 145                                     |
| `/usr/sbin/sysctl`                                       | 90                                             | 0                                       |
| `/usr/bin/uname`, `/usr/sbin/ioreg`, `/usr/sbin/netstat` | 30 each                                        | 0                                       |
| `/usr/bin/pmset`, `/bin/date`                            | 0                                              | 145 each                                |

At the start, once: the list, and `/usr/bin/sudo -k`. Nothing else ran: no `tart`, `security`, `osascript`, `launchctl`, `tailscale` or `ssh`.

1. Held. The engine wrote only `memory.db` (with its journal, `-wal` and `-shm`, removed at the end), `engine.lock`, `logs/engine.log`, its two sockets (removed at the end) and the folders `.local/state/spwn-next`, `.local/share/spwn-next/vms`, and the roots `.local/state` and `.local/share` the fake home lacked. `sudo -k` opened `502` in sudo's folder of tickets read-write and wrote nothing: that folder holds no ticket of the account, and its listing is unchanged. The account's `~/.cache/npm/_logs` and `~/.cache/station/sizes.json` moved every five minutes, by the guest's own `station guest` and an npm the trace does not follow, before the engine started as after.
2. Held, with `sudo -k` the one act, as named.
3. Held: once per page read, and once per period of two beats, the second beat answered from the list kept.
4. Held: no TCP socket at the start or the end; the engine ended at the close of its stdin.
